import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { INTERVIEWER_SYSTEM_PROMPT, buildPhasePrompt } from "@/lib/prompts";
import {
  getResumeById,
  generateInterviewerResponse,
  saveMessage,
} from "@/lib/interview";

/**
 * POST /api/interview/start
 *
 * Body: { resumeId: string }
 *
 * 1. Creates a new interview session in Supabase
 * 2. Loads the parsed resume data
 * 3. Generates the first Phase 1 (background) question via Gemini
 * 4. Persists the interviewer message
 */
export async function POST(request: NextRequest) {
  let resumeFound = false;

  try {
    const body = await request.json();
    const { resumeId } = body;

    if (!resumeId || typeof resumeId !== "string") {
      return NextResponse.json(
        { error: "resumeId is required" },
        { status: 400 }
      );
    }

    // Verify the resume exists
    const resume = await getResumeById(resumeId);
    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }
    resumeFound = true;

    // Create a new interview session
    const supabase = createServiceClient();
    const { data: session, error: sessionError } = await (supabase as any)
      .from("interview_sessions")
      .insert({
        resume_id: resumeId,
        current_phase: "background",
        status: "in_progress",
      })
      .select()
      .single();

    if (sessionError) {
      console.error("Session creation error:", sessionError);
      return NextResponse.json(
        { error: "Failed to create interview session" },
        { status: 500 }
      );
    }

    // Build the system prompt for Phase 1
    const phasePrompt = buildPhasePrompt("background", {
      ...resume.parsed_sections,
      field: resume.field ?? undefined,
    });
    const systemPrompt = `${INTERVIEWER_SYSTEM_PROMPT}\n\n${phasePrompt}`;

    // Generate the first interview question
    const { text } = await generateInterviewerResponse(systemPrompt, []);

    // Persist the interviewer message
    const message = await saveMessage(
      session.id,
      "interviewer",
      text,
      "background"
    );

    return NextResponse.json({
      sessionId: session.id,
      phase: "background",
      message: {
        id: message.id,
        role: "interviewer",
        content: text,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Start interview error:", message);

    // Distinguish error types to help the client show a useful message
    if (message.includes("API key")) {
      return NextResponse.json(
        {
          error: "AI service is not configured. Please check your GEMINI_API_KEY.",
          detail: message,
          resumeExists: resumeFound,
        },
        { status: 500 }
      );
    }

    if (message.includes("SAFETY") || message.includes("blocked")) {
      return NextResponse.json(
        {
          error: "The interview question was blocked by safety filters. Please try again.",
          detail: message,
          resumeExists: resumeFound,
        },
        { status: 500 }
      );
    }

    if (message.includes("quota") || message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
      return NextResponse.json(
        {
          error: "AI service quota exceeded. Please wait a moment and try again.",
          detail: message,
          resumeExists: resumeFound,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error: "Failed to start interview",
        detail: message,
        resumeExists: resumeFound,
      },
      { status: 500 }
    );
  }
}
