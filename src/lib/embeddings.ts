import { getGenAI } from "./gemini";

/**
 * Generate a 768-dim embedding vector for the given text using
 * Gemini's text-embedding-004 model.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({ model: "text-embedding-004" });
  const result = await model.embedContent(text);
  const values = result.embedding.values;

  if (!values || values.length === 0) {
    throw new Error("Gemini embedding returned empty values");
  }

  return values;
}

/**
 * Generate embeddings for multiple texts in sequence (with rate limiting).
 */
export async function generateEmbeddings(
  texts: string[],
  onProgress?: (done: number, total: number) => void
): Promise<number[][]> {
  const results: number[][] = [];

  for (let i = 0; i < texts.length; i++) {
    try {
      const embedding = await generateEmbedding(texts[i]);
      results.push(embedding);
    } catch (error) {
      console.error(`Failed to embed text ${i}, retrying once...`, error);
      // Retry once after 1s delay
      await new Promise((resolve) => setTimeout(resolve, 1000));
      try {
        const retryEmbedding = await generateEmbedding(texts[i]);
        results.push(retryEmbedding);
      } catch (retryError) {
        console.error(`Retry also failed for text ${i}:`, retryError);
        // Push a zero vector as fallback so indices stay aligned
        results.push(new Array(768).fill(0));
      }
    }

    onProgress?.(i + 1, texts.length);

    // Rate limit: 4 requests per second (Gemini free tier limit)
    if (i < texts.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  return results;
}

/**
 * Parse the ML questions markdown file into structured question objects.
 */
export function parseQuestionsMarkdown(markdown: string): Array<{
  category: string;
  question: string;
  answer: string;
}> {
  const questions: Array<{
    category: string;
    question: string;
    answer: string;
  }> = [];

  // Split by category headers (##)
  const sections = markdown.split(/(?=^## )/m);

  for (const section of sections) {
    const headerMatch = section.match(/^## (.+)$/m);
    if (!headerMatch) continue;

    const category = headerMatch[1].trim();

    // Find all question blocks within this section
    // Questions start with "### N. " or just "### N."
    const questionBlocks = section.split(/(?=^### \d+\.)/m);

    for (const block of questionBlocks) {
      const questionMatch = block.match(/^### \d+\.\s*(.+)$/m);
      if (!questionMatch) continue;

      const question = questionMatch[1].trim();

      // Answer is the text after the question header until the next question or section
      const answerText = block
        .replace(/^### .+$/m, "")
        .replace(/^\*\*Answer:\*\*\s*/m, "")
        .trim();

      if (answerText) {
        questions.push({ category, question, answer: answerText });
      }
    }
  }

  return questions;
}
