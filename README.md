# 🎯 AI Mock Interview Trainer

An **industrial-grade AI-powered mock interview agent** that takes a resume PDF, parses it, and conducts a multi-phase technical/behavioral interview through a conversational chat interface. The system evaluates responses across all phases and generates a detailed final report.

> **Author:** Konapala Tarakananda

---

## ✨ Features

- **📄 Resume Upload & AI Parsing** — Drag-and-drop your PDF resume. Gemini 2.5 Flash extracts structured sections (experience, projects, skills, education) and auto-detects your field (ML Engineering, NLP, Computer Vision, etc.).

- **🎙️ 5-Phase Interview** — A complete interview experience:
  - **Phase 1:** Background introduction (warm-up)
  - **Phase 2 & 3:** Socratic/Russian Doll deep-dive — drills progressively deeper into your projects
  - **Phase 4:** Factual ML knowledge questions (from a curated question bank with similarity search)
  - **Phase 5:** Behavioral questions with multi-dimensional scoring

- **🗣️ Voice Input** — Speak your answers using the built-in microphone button (browser SpeechRecognition API). Text fallback always available.

- **📊 AI Evaluation** — Every phase is evaluated by Gemini:
  - Socrates Depth metric for technical deep-dives
  - Factual accuracy scoring
  - Behavioral composite (proactiveness, vision, realism, teamwork)
  - Weighted overall score with a professional summary

- **📈 Final Report** — Per-phase scorecards, visual score bars, detailed metrics, and a Gemini-generated summary with strengths/improvements.

---

## 🚀 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 |
| **Backend** | Next.js API Routes (serverless) |
| **Database** | Supabase (PostgreSQL + pgvector) |
| **AI/ML** | Google Gemini 2.5 Flash (chat, parsing, evaluation, embeddings) |
| **Vector Search** | pgvector (768-dim embeddings from `text-embedding-004`) |
| **Voice** | Web Speech API (SpeechRecognition) |

---

## 📋 Prerequisites

- **Node.js** 18+ and npm/pnpm/yarn/bun
- **Supabase project** (free tier works) — [Create one here](https://supabase.com/dashboard/projects)
- **Gemini API key** (free tier available) — [Get one here](https://aistudio.google.com/apikey)

---

## 🛠️ Setup

### 1. Clone & Install

```bash
cd interview-trainer
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Description | Where to Get It |
|---|---|---|
| `GEMINI_API_KEY` | Google Gemini API key | [Google AI Studio](https://aistudio.google.com/apikey) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Supabase Dashboard → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key | Same page as above |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Same page as above (secret — keep safe!) |

### 3. Database Setup

Run the SQL migrations in your Supabase SQL Editor:

1. Open your [Supabase Dashboard](https://supabase.com/dashboard/projects)
2. Go to **SQL Editor**
3. Run `supabase/migration.sql` — creates all tables, indexes, and the `match_questions` function
4. Run `supabase/migration_002_embeddings.sql` — updates vector dimensions to 768

### 4. Seed ML Questions (Optional)

Populates the `ml_questions` table with 31 curated ML interview questions and their vector embeddings:

```bash
npm run seed
```

### 5. Start the Dev Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🧪 Usage

1. **Upload your resume** — Drag & drop a PDF or click to browse
2. **Start the interview** — Click "Start Interview" after parsing
3. **Answer questions** — Type or use the microphone button to speak
4. **Progress through phases** — The AI automatically transitions between phases
5. **Get your report** — After completion, view your detailed evaluation

### Generating a Sample Resume

```bash
node scripts/generate-sample-resume.js
```

Creates `sample-resume.pdf` — a realistic ML Engineer resume for testing.

---

## 🏗️ Project Structure

```
interview-trainer/
├── src/
│   ├── app/
│   │   ├── page.tsx                    # Homepage (resume upload)
│   │   ├── layout.tsx                  # Root layout with header
│   │   ├── globals.css                 # Tailwind + custom animations
│   │   ├── interview/
│   │   │   └── page.tsx                # Interview chat + report UI
│   │   └── api/
│   │       ├── resume/upload/          # PDF upload & Gemini parsing
│   │       ├── interview/start/        # Create session & first question
│   │       ├── interview/chat/         # Message exchange & phase transitions
│   │       ├── interview/report/       # Final evaluation report
│   │       └── questions/search/       # ML question bank search
│   ├── lib/
│   │   ├── gemini.ts                   # Gemini API client, PDF parsing, error handling
│   │   ├── interview.ts                # Session management, message formatting
│   │   ├── prompts.ts                  # Interviewer system prompts per phase
│   │   ├── evaluation.ts               # Per-phase evaluators + final report
│   │   ├── embeddings.ts               # Vector embedding generation
│   │   ├── seed-questions.ts           # ML questions seeder script
│   │   └── supabase.ts                 # Supabase client (anon + service role)
│   └── types/
│       └── database.ts                 # TypeScript types for all tables
├── supabase/
│   ├── migration.sql                   # DB schema + pgvector + match function
│   └── migration_002_embeddings.sql     # 768-dim vector migration
├── scripts/
│   └── generate-sample-resume.js       # Sample resume PDF generator
└── ML_INTERVIEW_QUESTIONS.md           # Curated ML interview Q&A bank
```

---

## 📊 Interview Phases Detail

| Phase | Name | Scoring | Method |
|---|---|---|---|
| 1 | Background Introduction | Not scored | Open-ended questions about resume |
| 2 | Technical Deep Dive 1 | Socrates Depth (1–10) | Socratic drill-down on primary project |
| 3 | Technical Deep Dive 2 | Socrates Depth (1–10) | Socratic drill-down on secondary project |
| 4 | Factual ML Knowledge | Accuracy (X/5) | Field-relevant ML questions from bank |
| 5 | Behavioral Questions | Composite (4 dimensions) | Career & teamwork questions |

---

## 🔮 Future Plans

- **Text-to-Speech** — Gemini TTS for AI interviewer voice output
- **Anxiety Detection** — Speech pattern analysis (speed, pauses, filler words)
- **CI/CD Pipeline** — GitHub Actions → AWS/Vercel deployment
- **Anti-cheating System** — Tab-switching detection, focus tracking
- **Multi-language Support**
- **Interview Recording & Playback**

---

## 📄 License

MIT
