import { GoogleGenerativeAI } from "@google/generative-ai";
import { GoogleAIFileManager } from "@google/generative-ai/server";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

let _apiKey: string | null = null;
let _genAI: GoogleGenerativeAI | null = null;
let _fileManager: GoogleAIFileManager | null = null;

function getApiKey() {
  if (!_apiKey) _apiKey = requireEnv("GEMINI_API_KEY");
  return _apiKey;
}

export function getGenAI() {
  if (!_genAI) _genAI = new GoogleGenerativeAI(getApiKey());
  return _genAI;
}

function getFileManager() {
  if (!_fileManager) _fileManager = new GoogleAIFileManager(getApiKey());
  return _fileManager;
}

/**
 * Get the generative model instance.
 * Defaults to gemini-2.5-flash (fast, cost-effective).
 */
export function getModel(model = "gemini-2.5-flash") {
  return getGenAI().getGenerativeModel({ model });
}

/**
 * Classify a Gemini API error into a user-friendly message with HTTP status.
 * Returns null if the error is not a recognizable Gemini error.
 */
export function classifyGeminiError(
  error: unknown
): { message: string; detail: string; status: number; retryAfter?: number } | null {
  const msg =
    error instanceof Error ? error.message : String(error ?? "Unknown error");

  // Rate-limit / quota exceeded (429)
  if (
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("Too Many Requests") ||
    msg.includes("rate_limit")
  ) {
    return {
      message:
        "AI service quota exceeded. The Gemini free tier has a low request limit. Please wait a minute and try again, or upgrade your plan at https://aistudio.google.com/apikey",
      detail: msg,
      status: 429,
      retryAfter: 60,
    };
  }

  // API key issues
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key") ||
    msg.includes("unauthorized") ||
    msg.includes("PERMISSION_DENIED")
  ) {
    return {
      message:
        "AI service is not configured correctly. Please check that your GEMINI_API_KEY is valid in the .env.local file. Get a key at https://aistudio.google.com/apikey",
      detail: msg,
      status: 401,
    };
  }

  // Safety block
  if (msg.includes("SAFETY") || msg.includes("blocked") || msg.includes("safety")) {
    return {
      message:
        "The resume content was blocked by AI safety filters. Try a different PDF.",
      detail: msg,
      status: 422,
    };
  }

  // Model not found / unavailable
  if (
    msg.includes("not found") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("model") && msg.includes("not")
  ) {
    return {
      message:
        "AI model is unavailable. The gemini-2.5-flash model may not be enabled for your API key.",
      detail: msg,
      status: 503,
    };
  }

  // Network / timeout
  if (
    msg.includes("network") ||
    msg.includes("timeout") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("UNAVAILABLE")
  ) {
    return {
      message:
        "AI service is temporarily unavailable. Please check your internet connection and try again.",
      detail: msg,
      status: 503,
      retryAfter: 10,
    };
  }

  // File processing failure (from Gemini File API)
  if (msg.includes("file processing failed") || msg.includes("timed out")) {
    return {
      message: msg.includes("timed out")
        ? "AI took too long to process your PDF. Please try uploading a smaller or simpler PDF."
        : "AI failed to process your PDF. Please try again or use a different PDF.",
      detail: msg,
      status: 422,
    };
  }

  return null;
}

/**
 * Sleep for the given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry an async function with exponential backoff for transient errors.
 * Retries on: 429 (quota), 503 (unavailable), network/timeout errors.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number; label?: string } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 2000;
  const label = options.label ?? "operation";
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      const msg =
        error instanceof Error ? error.message : String(error ?? "");

      const isRetryable =
        msg.includes("429") ||
        msg.includes("quota") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("Too Many Requests") ||
        msg.includes("rate_limit") ||
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("DEADLINE_EXCEEDED") ||
        msg.includes("network") ||
        msg.includes("timeout");

      if (!isRetryable || attempt >= maxRetries) {
        throw error;
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt);
      console.warn(
        `[withRetry] ${label} failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${delayMs}ms...`,
        msg.slice(0, 100)
      );
      await sleep(delayMs);
    }
  }

  throw lastError;
}

/**
 * Parse a resume PDF using Gemini's vision capabilities.
 * Steps:
 * 1. Upload the PDF file via the File API
 * 2. Reference the file URI in a structured extraction prompt
 * 3. Return parsed sections as JSON
 *
 * Automatically retries on transient failures (quota, network).
 */
export async function parseResumePdf(filePath: string, mimeType = "application/pdf") {
  // Step 1: Upload the PDF to Gemini's File API (with retry)
  const fm = getFileManager();
  const uploadResult = await withRetry(
    () => fm.uploadFile(filePath, { mimeType }),
    { label: "uploadFile", maxRetries: 2, baseDelayMs: 3000 }
  );

  const fileUri = uploadResult.file.uri;

  // Step 2: Wait for the file to be processed (max 60s timeout)
  let file = await withRetry(
    () => fm.getFile(uploadResult.file.name),
    { label: "getFile", maxRetries: 1 }
  );
  let retries = 0;
  const maxRetries = 60;
  while (file.state === "PROCESSING" && retries < maxRetries) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    file = await fm.getFile(uploadResult.file.name);
    retries++;
  }

  if (file.state === "FAILED") {
    throw new Error("Gemini file processing failed");
  }

  if (file.state === "PROCESSING") {
    throw new Error("Gemini file processing timed out after 60 seconds");
  }

  // Step 3: Send to model with structured extraction prompt (with retry)
  const model = getModel();
  const prompt = `You are a resume parser. Extract the following sections from this resume PDF and return them as valid JSON. Do not include markdown code blocks or any text outside the JSON.

{
  "background": "Brief professional summary / objective statement (if present)",
  "education": "List of degrees, institutions, and graduation years",
  "experience": [
    {
      "title": "Job title",
      "company": "Company name",
      "description": "Key responsibilities and achievements",
      "technologies": ["tech1", "tech2"]
    }
  ],
  "projects": [
    {
      "name": "Project name",
      "description": "What the project does and key technical details",
      "technologies": ["tech1", "tech2"]
    }
  ],
  "skills": ["skill1", "skill2"]
}

Extract as much detail as possible from each section. If a section is empty, use an empty array or empty string.`;

  const result = await withRetry(
    () =>
      model.generateContent([
        {
          fileData: {
            fileUri,
            mimeType,
          },
        },
        { text: prompt },
      ]),
    { label: "generateContent", maxRetries: 2, baseDelayMs: 4000 }
  );

  const text = result.response.text();

  // Parse the JSON response, cleaning up any markdown artifacts
  const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
  return JSON.parse(cleaned);
}

/**
 * Detect the candidate's primary field based on their resume sections.
 */
export function detectField(sections: {
  skills?: string[];
  experience?: Array<{ technologies?: string[] }>;
  projects?: Array<{ technologies?: string[] }>;
}): string {
  const keywords: Record<string, string[]> = {
    "Natural Language Processing": [
      "nlp",
      "natural language",
      "transformer",
      "bert",
      "gpt",
      "llm",
      "rag",
      "text classification",
      "sentiment",
      "tokenization",
    ],
    "Computer Vision": [
      "computer vision",
      "cnn",
      "image classification",
      "object detection",
      "yolo",
      "segmentation",
      "opencv",
      "image processing",
    ],
    "ML Engineering": [
      "machine learning",
      "deep learning",
      "pytorch",
      "tensorflow",
      "model deployment",
      "mlops",
      "feature engineering",
      "training pipeline",
    ],
    "Data Science": [
      "data science",
      "statistics",
      "a/b testing",
      "visualization",
      "hypothesis testing",
      "regression",
    ],
    "AI Research": [
      "research",
      "publication",
      "paper",
      "novel",
      "state-of-the-art",
      "sota",
    ],
  };

  const allText = [
    ...(sections.skills ?? []).map((s) => s.toLowerCase()),
    ...(sections.experience ?? []).flatMap((e) =>
      (e.technologies ?? []).map((t) => t.toLowerCase())
    ),
    ...(sections.projects ?? []).flatMap((p) =>
      (p.technologies ?? []).map((t) => t.toLowerCase())
    ),
  ].join(" ");

  let bestField = "ML Engineering";
  let bestScore = 0;

  for (const [field, fieldKeywords] of Object.entries(keywords)) {
    const score = fieldKeywords.filter((kw) => allText.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestField = field;
    }
  }

  return bestField;
}
