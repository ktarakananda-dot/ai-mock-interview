-- Migration 002: Update vector dimension for Gemini text-embedding-004 (768d)
-- Gemini embeddings output 768 dimensions, not 384

-- Drop the old index and function first
DROP INDEX IF EXISTS idx_ml_questions_embedding;
DROP FUNCTION IF EXISTS match_questions;

-- Drop and recreate the embedding column with 768 dimensions
ALTER TABLE ml_questions 
  ALTER COLUMN embedding TYPE vector(768) USING embedding::vector(768);

-- Recreate the index for 768-dim vectors
CREATE INDEX IF NOT EXISTS idx_ml_questions_embedding ON ml_questions
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Recreate the match function for 768-dim vectors
CREATE OR REPLACE FUNCTION match_questions(
  query_embedding vector(768),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  category TEXT,
  question TEXT,
  answer TEXT,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ml_questions.id,
    ml_questions.category,
    ml_questions.question,
    ml_questions.answer,
    1 - (ml_questions.embedding <=> query_embedding) AS similarity
  FROM ml_questions
  WHERE 1 - (ml_questions.embedding <=> query_embedding) > match_threshold
  ORDER BY ml_questions.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
