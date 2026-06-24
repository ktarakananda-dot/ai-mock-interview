export interface Database {
  public: {
    Tables: {
      resumes: {
        Row: Resume;
        Insert: Omit<Resume, "id" | "created_at">;
        Update: Partial<Omit<Resume, "id">>;
      };
      interview_sessions: {
        Row: InterviewSession;
        Insert: Omit<InterviewSession, "id" | "created_at">;
        Update: Partial<Omit<InterviewSession, "id">>;
      };
      chat_messages: {
        Row: ChatMessage;
        Insert: Omit<ChatMessage, "id" | "created_at">;
        Update: Partial<Omit<ChatMessage, "id">>;
      };
      evaluation_results: {
        Row: EvaluationResult;
        Insert: Omit<EvaluationResult, "id" | "created_at">;
        Update: Partial<Omit<EvaluationResult, "id">>;
      };
      ml_questions: {
        Row: MlQuestion;
        Insert: Omit<MlQuestion, "id" | "created_at">;
        Update: Partial<Omit<MlQuestion, "id">>;
      };
    };
    Functions: {
      match_questions: {
        Args: {
          query_embedding: number[];
          match_threshold: number;
          match_count: number;
        };
        Returns: Array<{
          id: string;
          category: string;
          question: string;
          answer: string;
          similarity: number;
        }>;
      };
    };
  };
}

export interface Resume {
  id: string;
  user_id?: string | null;
  raw_text: string;
  parsed_sections: ResumeSections;
  field?: string | null;
  created_at: string;
}

export interface ResumeSections {
  background?: string;
  education?: string;
  experience?: ExperienceItem[];
  projects?: ProjectItem[];
  skills?: string[];
}

export interface ExperienceItem {
  title: string;
  company: string;
  description: string;
  technologies?: string[];
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies?: string[];
}

export interface InterviewSession {
  id: string;
  user_id?: string | null;
  resume_id: string;
  current_phase: InterviewPhase;
  status: SessionStatus;
  created_at: string;
}

export type InterviewPhase = "background" | "deep_dive_1" | "deep_dive_2" | "factual" | "behavioral" | "complete";

export type SessionStatus = "in_progress" | "paused" | "completed" | "cancelled";

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "interviewer" | "candidate";
  content: string;
  phase: InterviewPhase;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface EvaluationResult {
  id: string;
  session_id: string;
  phase: InterviewPhase;
  metrics: EvaluationMetrics;
  total_score?: number | null;
  created_at: string;
}

export interface EvaluationMetrics {
  // Phase 2 & 3: Socrates depth metric
  socrates_depth?: number;
  max_depth?: number;

  // Phase 4: Factual accuracy
  questions_correct?: number;
  total_questions?: number;

  // Phase 5: Behavioral scoring
  proactiveness_score?: number;
  visionary_score?: number;
  realistic_score?: number;
  teamwork_score?: number;
  follow_up_asked?: boolean;

  // Overall
  notes?: string;
}

export interface MlQuestion {
  id: string;
  category: string;
  question: string;
  answer: string;
  embedding?: number[] | null;
  created_at: string;
}
