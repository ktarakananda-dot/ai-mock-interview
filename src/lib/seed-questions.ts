import fs from "node:fs";
import path from "node:path";
import { createServiceClient } from "./supabase";
import { generateEmbeddings, parseQuestionsMarkdown } from "./embeddings";

/**
 * Seed the ML questions bank from the markdown file.
 * Generates embeddings and stores everything in Supabase.
 */
export async function seedQuestions() {
  const supabase = createServiceClient();

  // Read the questions markdown file
  const mdPath = path.join(process.cwd(), "ML_INTERVIEW_QUESTIONS.md");
  const markdown = fs.readFileSync(mdPath, "utf-8");

  // Parse into structured question objects
  const questions = parseQuestionsMarkdown(markdown);
  console.log(`Found ${questions.length} questions to seed.`);

  // Check which questions already exist (by question text)
  const { data: existing } = await supabase
    .from("ml_questions")
    .select("question");

  const existingQuestions = new Set(
    (existing ?? []).map((q: { question: string }) => q.question.trim().toLowerCase())
  );

  const newQuestions = questions.filter(
    (q) => !existingQuestions.has(q.question.trim().toLowerCase())
  );

  if (newQuestions.length === 0) {
    console.log("All questions already seeded. Nothing to do.");
    return { total: questions.length, seeded: 0 };
  }

  console.log(`Generating embeddings for ${newQuestions.length} new questions...`);

  // Generate embeddings for the question text (we embed the question for search)
  const textsForEmbedding = newQuestions.map((q) => q.question);
  const embeddings = await generateEmbeddings(textsForEmbedding, (done, total) => {
    if (done % 5 === 0 || done === total) {
      console.log(`  Embedding progress: ${done}/${total}`);
    }
  });

  // Insert into Supabase
  const rows = newQuestions.map((q, i) => ({
    category: q.category,
    question: q.question,
    answer: q.answer,
    embedding: embeddings[i],
  }));

  // Insert in batches of 10 (to avoid request size limits)
  const batchSize = 10;
  let inserted = 0;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from("ml_questions").insert(batch);

    if (error) {
      console.error(`Failed to insert batch ${i / batchSize + 1}:`, error.message);
    } else {
      inserted += batch.length;
      console.log(`  Inserted batch ${i / batchSize + 1}: ${batch.length} questions`);
    }
  }

  console.log(`\nDone! Seeded ${inserted}/${newQuestions.length} new questions.`);
  return { total: questions.length, seeded: inserted };
}

// Run directly if called as a script
const isMain = process.argv[1]?.includes("seed-questions");
if (isMain) {
  // Load env vars from .env.local
  const dotenv = require("dotenv");
  dotenv.config({ path: path.join(process.cwd(), ".env.local") });

  seedQuestions()
    .then((result) => {
      console.log(
        `\nSeed complete: ${result.seeded} new questions added (${result.total} total in file).`
      );
      process.exit(0);
    })
    .catch((error) => {
      console.error("Seed failed:", error);
      process.exit(1);
    });
}
