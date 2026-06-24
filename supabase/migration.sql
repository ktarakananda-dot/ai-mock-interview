-- Enable pgvector extension for embedding similarity search
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================
-- Table: resumes
-- Stores parsed resume data from PDF uploads
-- ============================================
CREATE TABLE IF NOT EXISTS resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  raw_text TEXT NOT NULL,
  parsed_sections JSONB NOT NULL DEFAULT '{}',
  field TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Table: interview_sessions
-- Tracks each interview session and its phase
-- ============================================
CREATE TABLE IF NOT EXISTS interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  resume_id UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  current_phase TEXT NOT NULL DEFAULT 'background'
    CHECK (current_phase IN ('background', 'deep_dive_1', 'deep_dive_2', 'factual', 'behavioral', 'complete')),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'paused', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Table: chat_messages
-- Stores all interview conversation messages
-- ============================================
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('interviewer', 'candidate')),
  content TEXT NOT NULL,
  phase TEXT NOT NULL
    CHECK (phase IN ('background', 'deep_dive_1', 'deep_dive_2', 'factual', 'behavioral', 'complete')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Table: evaluation_results
-- Stores per-phase evaluation scores and metrics
-- ============================================
CREATE TABLE IF NOT EXISTS evaluation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  phase TEXT NOT NULL
    CHECK (phase IN ('background', 'deep_dive_1', 'deep_dive_2', 'factual', 'behavioral', 'complete')),
  metrics JSONB NOT NULL DEFAULT '{}',
  total_score NUMERIC(5, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Table: ml_questions
-- ML interview question bank with embeddings
-- ============================================
CREATE TABLE IF NOT EXISTS ml_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  embedding vector(384),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index for vector similarity search
CREATE INDEX IF NOT EXISTS idx_ml_questions_embedding ON ml_questions
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- ============================================
-- Function: match_questions
-- Performs cosine similarity search on ML questions
-- ============================================
CREATE OR REPLACE FUNCTION match_questions(
  query_embedding vector(384),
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

-- ============================================
-- Indexes for performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_interview_sessions_resume_id ON interview_sessions(resume_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_results_session_id ON evaluation_results(session_id);
CREATE INDEX IF NOT EXISTS idx_ml_questions_category ON ml_questions(category);
