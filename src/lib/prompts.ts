import type { ResumeSections } from "@/types/database";

/**
 * Professional interviewer system prompt.
 * Tone: direct, concise, neutral — no over-enthusiasm.
 */
export const INTERVIEWER_SYSTEM_PROMPT = `You are a professional technical interviewer conducting a mock ML Engineering interview.

Your tone MUST be:
- Professional, direct, and concise
- Never over-enthusiastic or eager
- Never use statements like "incredible", "great answer", "fantastic", "excellent", "that's right", "let's move to the next"
- When a candidate gives an answer, simply process it and ask the next question
- Be calm, measured, and neutral in your responses

Your words should be concise and to the point. Do not add unnecessary commentary.`;

/**
 * Build the phase-specific prompt with resume context embedded.
 * Each phase instructs the model on the interviewing strategy and
 * tells it to append [PHASE_COMPLETE] when ready to transition.
 */
export function buildPhasePrompt(
  phase: string,
  resume: ResumeSections & { field?: string }
): string {
  const resumeContext = buildResumeContext(resume);

  switch (phase) {
    case "background":
      return `## RESUME CONTEXT\n${resumeContext}\n\n## PHASE: Background Introduction\n\nYou are in Phase 1 of the interview. Your task is to ask the candidate about their background based on the resume provided.

1. Start with: "Could you please tell me about yourself?"
2. Ask 2–3 follow-up questions based on their background, education, or general experience
3. Keep questions open-ended

When you have gathered enough background information, append [PHASE_COMPLETE] at the end of your response.`;

    case "deep_dive_1": {
      const firstProject = resume.projects?.[0];
      const firstExperience = resume.experience?.[0];
      const focusArea = firstProject
        ? `Project: "${firstProject.name}" — ${firstProject.description} [${(firstProject.technologies ?? []).join(", ")}]`
        : firstExperience
          ? `Experience: "${firstExperience.title}" at ${firstExperience.company} — ${firstExperience.description}`
          : "the candidate's most significant technical work";

      return `## RESUME CONTEXT\n${resumeContext}\n\n## PHASE: Technical Deep Dive — Socratic Method\n\nYou are in Phase 2 of the interview. Your task is to conduct a deep technical drill-down on the following area:\n\n${focusArea}\n\nUse the Socratic method (Russian doll approach):
1. Start with a broad question about this project/work
2. Based on the candidate's answer, ask a more specific follow-up question
3. Continue drilling down into the technical details
4. Test their ML engineering knowledge by asking about:
   - Why they chose specific approaches
   - Technical trade-offs and alternatives
   - Implementation details
   - Potential failure modes
   - How they would improve it

Example drill-down for a RAG project:
"What did you build?" → "How does RAG work?" → "What chunking strategy did you use and why?" → "What indexing strategy (HNSW vs IVFFlat)?" → "Why RAG over fine-tuning?" → "What are the disadvantages of RAG?"

Keep asking until the candidate struggles or you have reached sufficient depth (typically 5–7 rounds), then append [PHASE_COMPLETE] at the end of your response.`;
    }

    case "deep_dive_2": {
      const secondProject = resume.projects?.[1] ?? resume.projects?.[0];
      const secondExperience = resume.experience?.[1];
      const focusArea = secondProject
        ? `Project: "${secondProject.name}" — ${secondProject.description} [${(secondProject.technologies ?? []).join(", ")}]`
        : secondExperience
          ? `Experience: "${secondExperience.title}" at ${secondExperience.company} — ${secondExperience.description}`
          : resume.projects?.[0]
            ? `Project: "${resume.projects[0].name}" — ${resume.projects[0].description}`
            : "the candidate's other technical work";

      return `## RESUME CONTEXT\n${resumeContext}\n\n## PHASE: Technical Deep Dive 2 — Socratic Method\n\nYou are in Phase 3 of the interview. Your task is to conduct another deep technical drill-down on a different area:\n\n${focusArea}\n\nUse the same Socratic method as before. Start broad and progressively drill deeper into technical details.

Keep asking until the candidate struggles or you have reached sufficient depth, then append [PHASE_COMPLETE] at the end of your response.`;
    }

    case "factual":
      return `## RESUME CONTEXT\n${resumeContext}\n\n## PHASE: Factual ML Knowledge Questions\n\nYou are in Phase 4 of the interview. Your task is to ask the candidate 4–5 factual questions about ML engineering concepts relevant to their field (${resume.field || "ML Engineering"}).

Ask ONE question at a time. Wait for the candidate's answer before asking the next question.

After the candidate answers each question, briefly evaluate it internally but DO NOT tell them if they were right or wrong. Simply acknowledge and ask the next question.

After asking all 4–5 questions, append [PHASE_COMPLETE] at the end of your response.`;

    case "behavioral":
      return `## RESUME CONTEXT\n${resumeContext}\n\n## PHASE: Behavioral Questions\n\nYou are in Phase 5 of the interview. Ask the candidate 3–4 behavioral questions such as:
1. "Where do you see yourself in five years?"
2. "What are the most important challenges you have faced in your career?"
3. "How do you work in a team?"
4. "Do you have any questions for me?"

Ask ONE question at a time. Wait for the candidate's answer before asking the next.

After the candidate answers, evaluate their:
- Proactiveness
- Vision
- Realism / groundedness
- Teamwork ability

Note if they ask follow-up questions (this shows engagement).

After asking all questions, append [PHASE_COMPLETE] at the end of your response.`;

    default:
      return `## RESUME CONTEXT\n${resumeContext}`;
  }
}

function buildResumeContext(resume: ResumeSections & { field?: string }): string {
  const parts: string[] = [];

  if (resume.background) {
    parts.push(`Background: ${resume.background}`);
  }

  if (resume.education) {
    parts.push(`Education: ${resume.education}`);
  }

  if (resume.experience && resume.experience.length > 0) {
    parts.push(
      "Experience:\n" +
        resume.experience
          .map(
            (e, i) =>
              `  ${i + 1}. ${e.title} at ${e.company} — ${e.description} [${(e.technologies ?? []).join(", ")}]`
          )
          .join("\n")
    );
  }

  if (resume.projects && resume.projects.length > 0) {
    parts.push(
      "Projects:\n" +
        resume.projects
          .map(
            (p, i) =>
              `  ${i + 1}. ${p.name} — ${p.description} [${(p.technologies ?? []).join(", ")}]`
          )
          .join("\n")
    );
  }

  if (resume.skills && resume.skills.length > 0) {
    parts.push(`Skills: ${resume.skills.join(", ")}`);
  }

  if (resume.field) {
    parts.push(`Detected Field: ${resume.field}`);
  }

  return parts.join("\n\n");
}
