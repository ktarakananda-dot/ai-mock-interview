import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

type SearchResult = {
  id: string;
  category: string;
  question: string;
  answer: string;
  similarity: number;
};

/**
 * Search for ML questions relevant to a given topic or field.
 * Uses Gemini embeddings + pgvector cosine similarity.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, count = 5, threshold = 0.6 } = body;

    if (!query || typeof query !== "string") {
      return NextResponse.json(
        { error: "Query is required" },
        { status: 400 }
      );
    }

    // Generate embedding for the search query using Gemini
    const embedding = await generateEmbedding(query);

    // Search using the Supabase pgvector match function
    const supabase = createServiceClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("match_questions", {
      query_embedding: embedding,
      match_threshold: threshold,
      match_count: count,
    });

    if (error) {
      console.error("Question search error:", error);
      return NextResponse.json(
        { error: "Failed to search questions" },
        { status: 500 }
      );
    }

    const results = (data ?? []) as SearchResult[];

    return NextResponse.json({
      results,
      total: results.length,
    });
  } catch (error) {
    console.error("Question search error:", error);
    return NextResponse.json(
      { error: "Failed to search questions" },
      { status: 500 }
    );
  }
}

/**
 * Get a fixed set of questions categorized by field.
 * When the embedding search is unavailable, falls back to category filtering.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const limit = Math.min(Number(searchParams.get("limit")) || 10, 50);

    const supabase = createServiceClient();

    let query = supabase.from("ml_questions").select("id, category, question, answer");

    if (category) {
      query = query.eq("category", category);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (query as any).limit(limit);

    if (error) {
      return NextResponse.json(
        { error: "Failed to fetch questions" },
        { status: 500 }
      );
    }

    return NextResponse.json({ results: data ?? [] });
  } catch (error) {
    console.error("Question fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch questions" },
      { status: 500 }
    );
  }
}
