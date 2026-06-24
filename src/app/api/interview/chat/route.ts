import { NextRequest, NextResponse } from "next/server";
import { INTERVIEWER_SYSTEM_PROMPT, buildPhasePrompt } from "@/lib/prompts";
import {
  getSessionById,
  getResumeById,
  getPhaseMessages,
  formatMessagesForGemini,
  generateInterviewerResponse,
  saveMessage,
  updateSessionPhase,
  getNextPhase,
} from "@/lib/interview";
import {
  evaluatePhase,
  saveEvaluation,
} from "@/lib/evaluation";

/**
 * POST /api/interview/chat
 *
 * Body: { sessionId: string, message: string }
 *
 * 1. Validates the session and resume
 * 2. Saves the candidate's answer
 * 3. Loads conversation history for the current phase
 * 4. Generates the next interviewer response via Gemini
 * 5. Checks for [PHASE_COMPLETE] signal and transitions phase if needed
 * 6. Returns the interviewer's response
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, message: candidateMessage } = body;

    if (!sessionId || typeof sessionId !== "string") {
      return NextResponse.json(
        { error: "sessionId is required" },
        { status: 400 }
      );
    }

    if (!candidateMessage || typeof candidateMessage !== "string") {
      return NextResponse.json(
        { error: "message is required" },
        { status: 400 }
      );
    }

    // Load session
    const session = await getSessionById(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.status === "completed" || session.status === "cancelled") {
      return NextResponse.json(
        { error: "Session is already completed" },
        { status: 400 }
      );
    }

    const phase = session.current_phase as string;
    if (phase === "complete") {
      return NextResponse.json(
        { error: "Interview is already complete" },
        { status: 400 }
      );
    }

    // Load resume
    const resume = await getResumeById(session.resume_id);
    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    // Save the candidate's message
    await saveMessage(session.id, "candidate", candidateMessage, phase);

    // Fetch conversation history for the current phase
    const phaseMessages = await getPhaseMessages(session.id, phase);
    const history = formatMessagesForGemini(phaseMessages);

    // Build the system prompt with phase instructions
    const phasePrompt = buildPhasePrompt(phase, {
      ...resume.parsed_sections,
      field: resume.field ?? undefined,
    });
    const systemPrompt = `${INTERVIEWER_SYSTEM_PROMPT}\n\n${phasePrompt}`;

    // Generate the next interviewer response
    const { text, phaseComplete } = await generateInterviewerResponse(
      systemPrompt,
      history
    );

    // Save the interviewer's response
    const savedMessage = await saveMessage(
      session.id,
      "interviewer",
      text,
      phase
    );

    // Handle phase transition
    let nextPhase = phase;
    let interviewComplete = false;

    if (phaseComplete) {
      // Evaluate the just-completed phase
      try {
        const evaluation = await evaluatePhase(phase, phaseMessages);
        await saveEvaluation(
          session.id,
          phase,
          evaluation.metrics,
          evaluation.total_score
        );
      } catch (evalError) {
        console.error(`Failed to evaluate phase ${phase}:`, evalError);
        // Non-blocking — continue with phase transition
      }

      nextPhase = getNextPhase(phase);
      interviewComplete = nextPhase === "complete";

      await updateSessionPhase(
        session.id,
        nextPhase,
        interviewComplete ? "completed" : undefined
      );
    }

    return NextResponse.json({
      message: {
        id: savedMessage.id,
        role: "interviewer",
        content: text,
      },
      phase: nextPhase,
      phaseComplete,
      interviewComplete,
    });
  } catch (error) {
    console.error("Chat error:", error);
    return NextResponse.json(
      { error: "Failed to process message" },
      { status: 500 }
    );
  }
}
