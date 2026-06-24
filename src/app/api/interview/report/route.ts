import { NextRequest, NextResponse } from "next/server";
import {
  getEvaluations,
  generateFinalReport,
} from "@/lib/evaluation";
import { getSessionById } from "@/lib/interview";

/**
 * GET /api/interview/report?sessionId=xxx
 *
 * Returns the aggregated evaluation report for a completed interview session.
 * Includes per-phase scores, overall score, and a Gemini-generated summary.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");

    if (!sessionId || typeof sessionId !== "string") {
      return NextResponse.json(
        { error: "sessionId is required" },
        { status: 400 }
      );
    }

    // Verify the session exists and is completed
    const session = await getSessionById(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Load all evaluation results
    const evaluations = await getEvaluations(sessionId);

    if (evaluations.length === 0) {
      return NextResponse.json(
        { error: "No evaluation results found. The interview may not be complete yet." },
        { status: 404 }
      );
    }

    // Generate the final report
    const report = await generateFinalReport(evaluations);

    return NextResponse.json({
      sessionId,
      status: session.status,
      currentPhase: session.current_phase,
      ...report,
    });
  } catch (error) {
    console.error("Report error:", error);
    return NextResponse.json(
      { error: "Failed to generate report" },
      { status: 500 }
    );
  }
}
