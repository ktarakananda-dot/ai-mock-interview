import { NextRequest, NextResponse } from "next/server";
import { writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseResumePdf, detectField, classifyGeminiError } from "@/lib/gemini";
import { createServiceClient } from "@/lib/supabase";
import type { ResumeSections } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Only PDF files are accepted" },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size must be under 10MB" },
        { status: 400 }
      );
    }

    // Save uploaded file temporarily
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const tempPath = join(tmpdir(), `resume-${Date.now()}.pdf`);
    await writeFile(tempPath, buffer);

    try {
      // Parse resume using Gemini
      const sections = await parseResumePdf(tempPath) as ResumeSections;

      // Detect candidate's primary field
      const field = detectField(sections);

      // Store in Supabase
      const supabase = createServiceClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: resume, error } = await (supabase as any)
        .from("resumes")
        .insert({
          raw_text: "",
          parsed_sections: sections,
          field,
        })
        .select()
        .single();

      if (error) {
        console.error("Supabase insert error:", error);
        return NextResponse.json(
          { error: "Failed to save resume data" },
          { status: 500 }
        );
      }

      return NextResponse.json({
        id: resume.id,
        sections,
        field,
      });
    } finally {
      // Clean up temp file
      await unlink(tempPath).catch(() => {});
    }
  } catch (error) {
    console.error("Resume upload error:", error);

    const geminiInfo = classifyGeminiError(error);
    if (geminiInfo) {
      return NextResponse.json(
        { error: geminiInfo.message, detail: geminiInfo.detail, retryAfter: geminiInfo.retryAfter },
        { status: geminiInfo.status }
      );
    }

    return NextResponse.json(
      { error: "Failed to process resume. Please ensure the PDF is readable." },
      { status: 500 }
    );
  }
}
