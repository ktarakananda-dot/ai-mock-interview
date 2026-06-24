import { getGenAI } from "./gemini";
import { createServiceClient } from "./supabase";
import type { ChatMessage } from "@/types/database";

/**
 * Ordered list of interview phases.
 */
const PHASE_ORDER = [
  "background",
  "deep_dive_1",
  "deep_dive_2",
  "factual",
  "behavioral",
  "complete",
] as const;

type InterviewPhase = (typeof PHASE_ORDER)[number];

/**
 * Return the next phase after the current one.
 * Returns "complete" if already at the last phase.
 */
export function getNextPhase(current: string): InterviewPhase {
  const index = PHASE_ORDER.indexOf(current as InterviewPhase);
  if (index === -1 || index >= PHASE_ORDER.length - 1) return "complete";
  return PHASE_ORDER[index + 1];
}

/**
 * Call Gemini with the given system instruction and conversation history.
 * Returns the generated text and whether the model signalled phase-complete.
 */
export async function generateInterviewerResponse(
  systemPrompt: string,
  conversationHistory: { role: string; content: string }[]
): Promise<{ text: string; phaseComplete: boolean }> {
  const genAI = getGenAI();
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: systemPrompt,
  });

  // formatMessagesForGemini already maps roles to "model"/"user".
  // Use them as-is; seed with a minimal user message when history is empty.
  const contents =
    conversationHistory.length > 0
      ? conversationHistory.map((msg) => ({
          role: msg.role,
          parts: [{ text: msg.content }],
        }))
      : [{ role: "user", parts: [{ text: "Begin the interview." }] }];

  const result = await model.generateContent({ contents });
  const text = result.response.text();

  const phaseComplete = text.includes("[PHASE_COMPLETE]");
  const cleanText = text.replace("[PHASE_COMPLETE]", "").trim();

  return { text: cleanText, phaseComplete };
}

/**
 * Format DB chat messages into the shape Gemini expects.
 * This is a passthrough that maps DB roles ("interviewer" | "candidate")
 * to Gemini roles ("model" | "user").
 */
export function formatMessagesForGemini(
  messages: ChatMessage[]
): { role: string; content: string }[] {
  return messages.map((m) => ({
    role: m.role === "interviewer" ? "model" : "user",
    content: m.content,
  }));
}

// ─── Supabase helpers (follow existing codebase convention: `as any`) ────

export async function getResumeById(resumeId: string) {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from("resumes")
    .select("*")
    .eq("id", resumeId)
    .single();
  return data;
}

export async function getSessionById(sessionId: string) {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from("interview_sessions")
    .select("*")
    .eq("id", sessionId)
    .single();
  return data;
}

/**
 * Fetch all chat messages for a given session + phase, ordered by creation time.
 */
export async function getPhaseMessages(
  sessionId: string,
  phase: string
): Promise<ChatMessage[]> {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from("chat_messages")
    .select("*")
    .eq("session_id", sessionId)
    .eq("phase", phase)
    .order("created_at", { ascending: true });

  return (data ?? []) as ChatMessage[];
}

/**
 * Insert a new chat message into the database.
 */
export async function saveMessage(
  sessionId: string,
  role: "interviewer" | "candidate",
  content: string,
  phase: string
) {
  const supabase = createServiceClient();
  const { data, error } = await (supabase as any)
    .from("chat_messages")
    .insert({
      session_id: sessionId,
      role,
      content,
      phase,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to save message: ${error.message}`);
  return data;
}

/**
 * Update the current phase (and optionally the status) of a session.
 */
export async function updateSessionPhase(
  sessionId: string,
  phase: string,
  status?: "in_progress" | "paused" | "completed" | "cancelled"
) {
  const supabase = createServiceClient();
  const update: Record<string, string> = { current_phase: phase };
  if (status) update.status = status;

  const { error } = await (supabase as any)
    .from("interview_sessions")
    .update(update)
    .eq("id", sessionId);

  if (error) throw new Error(`Failed to update session: ${error.message}`);
}
