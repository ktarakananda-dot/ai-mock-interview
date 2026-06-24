import { getGenAI } from "./gemini";
import { createServiceClient } from "./supabase";
import type { ChatMessage, EvaluationMetrics, EvaluationResult } from "@/types/database";

// ─── Phase evaluators ────────────────────────────────────────────────────

/**
 * Evaluate Phase 2 or 3 (Technical Deep Dive — Socratic Method).
 * Measures how deep the candidate was able to go.
 */
async function evaluateSocraticDepth(
  messages: ChatMessage[]
): Promise<{ metrics: EvaluationMetrics; total_score: number }> {
  const conversationText = formatConversation(messages);

  const prompt = `You are evaluating a technical interview deep-dive phase that uses the Socratic method.
The interviewer drilled down into the candidate's project/experience, each round going deeper.

Analyze the conversation below and return a JSON object with:
- socratesDepth: number (1-10) — How many consecutive follow-up rounds the candidate sustained before struggling
- maxDepth: number (1-10) — The deepest technical level reached (1=surface, 10=expert research-level)
- rounds: number — Total Q&A exchanges in this phase
- notes: string — Brief evaluation summary (2-3 sentences)

Return ONLY valid JSON. No markdown, no code fences.

CONVERSATION:
${conversationText}`;

  const result = await callGeminiForJson(prompt);
  const parsed = parseJsonResult<{
    socratesDepth: number;
    maxDepth: number;
    rounds: number;
    notes: string;
  }>(result, {
    socratesDepth: 5,
    maxDepth: 5,
    rounds: Math.floor(messages.length / 2),
    notes: "Evaluation could not be completed.",
  });

  const total_score = Math.round(
    ((parsed.socratesDepth + parsed.maxDepth) / 20) * 100
  );

  return {
    metrics: {
      socrates_depth: parsed.socratesDepth,
      max_depth: parsed.maxDepth,
      notes: `Rounds: ${parsed.rounds}. ${parsed.notes}`,
    },
    total_score,
  };
}

/**
 * Evaluate Phase 4 (Factual ML Knowledge).
 * Counts correct answers against total questions asked.
 */
async function evaluateFactualAccuracy(
  messages: ChatMessage[]
): Promise<{ metrics: EvaluationMetrics; total_score: number }> {
  const conversationText = formatConversation(messages);

  const prompt = `You are evaluating a factual ML knowledge phase of an interview.
The interviewer asked the candidate ML engineering questions one at a time.

Analyze the conversation below and evaluate each question-answer pair.
Determine whether the candidate's answer is factually correct, partially correct, or incorrect.

Return ONLY a JSON object with:
- questionsCorrect: number — How many questions the candidate answered correctly (be generous with partially correct)
- totalQuestions: number — Total number of factual questions asked by the interviewer
- notes: string — Brief summary of which areas were strong/weak (2-3 sentences)

Return ONLY valid JSON. No markdown, no code fences.

CONVERSATION:
${conversationText}`;

  const result = await callGeminiForJson(prompt);
  const parsed = parseJsonResult<{
    questionsCorrect: number;
    totalQuestions: number;
    notes: string;
  }>(result, {
    questionsCorrect: 0,
    totalQuestions: Math.ceil(messages.length / 2),
    notes: "Evaluation could not be completed.",
  });

  const total_score =
    parsed.totalQuestions > 0
      ? Math.round((parsed.questionsCorrect / parsed.totalQuestions) * 100)
      : 0;

  return {
    metrics: {
      questions_correct: parsed.questionsCorrect,
      total_questions: parsed.totalQuestions,
      notes: parsed.notes,
    },
    total_score,
  };
}

/**
 * Evaluate Phase 5 (Behavioral Questions).
 * Scores across multiple behavioral dimensions.
 */
async function evaluateBehavioral(
  messages: ChatMessage[]
): Promise<{ metrics: EvaluationMetrics; total_score: number }> {
  const conversationText = formatConversation(messages);

  const prompt = `You are evaluating a behavioral interview phase.
The interviewer asked the candidate behavioral/career questions.

Analyze the conversation below and score the candidate across these dimensions (1-10):
- proactivenessScore: Does the candidate take initiative? Show ownership?
- visionaryScore: Do they think strategically about their career and impact?
- realisticScore: Are their goals grounded and practical?
- teamworkScore: Do they demonstrate collaboration and team dynamics awareness?
- followUpAsked: boolean — Did the candidate ask any follow-up questions of the interviewer?

Return ONLY a JSON object with these exact fields. No markdown, no code fences.

CONVERSATION:
${conversationText}`;

  const result = await callGeminiForJson(prompt);
  const parsed = parseJsonResult<{
    proactivenessScore: number;
    visionaryScore: number;
    realisticScore: number;
    teamworkScore: number;
    followUpAsked: boolean;
    notes: string;
  }>(result, {
    proactivenessScore: 5,
    visionaryScore: 5,
    realisticScore: 5,
    teamworkScore: 5,
    followUpAsked: false,
    notes: "Evaluation could not be completed.",
  });

  const total_score = Math.round(
    ((parsed.proactivenessScore +
      parsed.visionaryScore +
      parsed.realisticScore +
      parsed.teamworkScore) /
      40) *
      100
  );

  // Deduct points if no follow-up was asked
  const adjusted_score = parsed.followUpAsked
    ? total_score
    : Math.max(0, total_score - 10);

  return {
    metrics: {
      proactiveness_score: parsed.proactivenessScore,
      visionary_score: parsed.visionaryScore,
      realistic_score: parsed.realisticScore,
      teamwork_score: parsed.teamworkScore,
      follow_up_asked: parsed.followUpAsked,
      notes: parsed.notes || undefined,
    },
    total_score: adjusted_score,
  };
}

// ─── Public API ──────────────────────────────────────────────────────────

/**
 * Evaluate a completed phase and return metrics + total score.
 */
export async function evaluatePhase(
  phase: string,
  messages: ChatMessage[]
): Promise<{ metrics: EvaluationMetrics; total_score: number }> {
  switch (phase) {
    case "background":
      return {
        metrics: { notes: "Phase 1 (Background): No scoring applied." },
        total_score: 0,
      };
    case "deep_dive_1":
    case "deep_dive_2":
      return evaluateSocraticDepth(messages);
    case "factual":
      return evaluateFactualAccuracy(messages);
    case "behavioral":
      return evaluateBehavioral(messages);
    default:
      return {
        metrics: { notes: `Unknown phase: ${phase}` },
        total_score: 0,
      };
  }
}

/**
 * Save an evaluation result to Supabase.
 */
export async function saveEvaluation(
  sessionId: string,
  phase: string,
  metrics: EvaluationMetrics,
  totalScore: number
): Promise<EvaluationResult> {
  const supabase = createServiceClient();
  const { data, error } = await (supabase as any)
    .from("evaluation_results")
    .insert({
      session_id: sessionId,
      phase,
      metrics,
      total_score: totalScore,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to save evaluation: ${error.message}`);
  return data as EvaluationResult;
}

/**
 * Load all evaluation results for a session.
 */
export async function getEvaluations(
  sessionId: string
): Promise<EvaluationResult[]> {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from("evaluation_results")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true });

  return (data ?? []) as EvaluationResult[];
}

/**
 * Generate a final report summary using all evaluations.
 */
export async function generateFinalReport(
  evaluations: EvaluationResult[]
): Promise<{
  phases: Array<{
    phase: string;
    score: number;
    metrics: EvaluationMetrics;
    label: string;
  }>;
  overallScore: number;
  summary: string;
}> {
  const phaseLabels: Record<string, string> = {
    background: "Background Introduction",
    deep_dive_1: "Technical Deep Dive 1",
    deep_dive_2: "Technical Deep Dive 2",
    factual: "Factual ML Knowledge",
    behavioral: "Behavioral Questions",
  };

  const phases = evaluations.map((e) => ({
    phase: e.phase,
    score: e.total_score ?? 0,
    metrics: e.metrics,
    label: phaseLabels[e.phase] || e.phase,
  }));

  // Calculate weighted overall score
  const scoredPhases = phases.filter(
    (p) => p.phase !== "background" && p.score > 0
  );
  const overallScore =
    scoredPhases.length > 0
      ? Math.round(
          scoredPhases.reduce((sum, p) => sum + p.score, 0) /
            scoredPhases.length
        )
      : 0;

  // Generate a summary paragraph using Gemini
  const evaluationSummary = evaluations
    .map((e) => {
      const label = phaseLabels[e.phase] || e.phase;
      const score = e.total_score ?? 0;
      const notes = e.metrics?.notes ?? "";
      return `Phase: ${label} — Score: ${score}/100\nNotes: ${notes}`;
    })
    .join("\n\n");

  const summaryPrompt = `You are generating a final interview feedback report for a mock ML Engineering interview.

Below are the per-phase evaluation results:

${evaluationSummary}

Write a concise, professional summary (3-4 sentences) of the candidate's overall performance.
Highlight their strengths, areas for improvement, and any notable patterns.
Be constructive and direct — avoid fluff.

Return ONLY the summary text. No extra formatting.`;

  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: summaryPrompt }] }],
    });
    const summary = result.response.text().trim();
    return { phases, overallScore, summary };
  } catch {
    // Fallback summary if Gemini fails
    const summary =
      scoredPhases.length > 0
        ? `The candidate completed all interview phases with an overall score of ${overallScore}/100. ${
            overallScore >= 80
              ? "Strong performance across the board."
              : overallScore >= 60
                ? "Competent performance with room for improvement in specific areas."
                : "Significant improvement needed in technical depth and knowledge."
          } Review the per-phase breakdown for detailed feedback.`
        : "Interview was completed but no evaluation data is available.";

    return { phases, overallScore, summary };
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function formatConversation(messages: ChatMessage[]): string {
  return messages
    .map(
      (m) =>
        `[${m.role === "interviewer" ? "Interviewer" : "Candidate"}]: ${m.content}`
    )
    .join("\n\n");
}

async function callGeminiForJson(prompt: string): Promise<string> {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
  const result = await model.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  });
  return result.response.text();
}

function parseJsonResult<T>(
  raw: string,
  fallback: T
): T {
  try {
    // Strip potential markdown fences
    let cleaned = raw.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
    }
    return JSON.parse(cleaned);
  } catch {
    return fallback;
  }
}
