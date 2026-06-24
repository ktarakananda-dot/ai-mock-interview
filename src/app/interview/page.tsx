"use client";

import { useState, useRef, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";

// ─── Types ───────────────────────────────────────────────────────────────

type Message = {
  id: string;
  role: "interviewer" | "candidate";
  content: string;
};

type Phase = keyof typeof PHASE_CONFIG;

// ─── Constants ────────────────────────────────────────────────────────────

const PHASE_CONFIG = {
  background: { label: "Background Introduction", step: 1 },
  deep_dive_1: { label: "Technical Deep Dive 1", step: 2 },
  deep_dive_2: { label: "Technical Deep Dive 2", step: 3 },
  factual: { label: "Factual ML Knowledge", step: 4 },
  behavioral: { label: "Behavioral Questions", step: 5 },
  complete: { label: "Interview Complete", step: 6 },
} as const;

const TOTAL_STEPS = 6;

// ─── Speech Recognition Hook ─────────────────────────────────────────────

function useSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [isSupported] = useState(() => {
    if (typeof window === "undefined") return false;
    return !!(
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    );
  });
  const [lastError, setLastError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const onResultRef = useRef<((text: string) => void) | null>(null);
  const userStoppedRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const restartCountRef = useRef(0);
  const MAX_RESTARTS = 5; // Reduced from 10 to minimize rapid cycling
  const MIN_COOLDOWN_MS = 1000; // Don't restart if onend fires within 1s of start

  const ERROR_MESSAGES: Record<string, string> = {
    network:
      "Network error — speech recognition requires an internet connection. Check your connection and try again.",
    "not-allowed":
      "Microphone access denied — please allow microphone permissions in your browser settings.",
    "audio-capture":
      "No microphone found — connect a microphone and try again.",
    "service-not-allowed":
      "Speech recognition service is blocked — try a different network or browser.",
  };

  const startListening = useCallback(
    (onResult: (text: string) => void) => {
      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      if (!SpeechRecognitionCtor) return;

      // Abort any existing session
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }

      // Clear previous errors on new attempt
      setLastError(null);

      onResultRef.current = onResult;
      userStoppedRef.current = false;
      finalTranscriptRef.current = "";
      restartCountRef.current = 0;

      // Track the last time we started a recognition instance (used for cooldown)
      let lastStartTime = 0;

      // Factory that creates a fully wired-up recognition instance
      const createRecognition = () => {
        const r = new SpeechRecognitionCtor();
        r.continuous = true;
        r.interimResults = true;
        r.lang = "en-US";

        // Per-instance flag: set to true when this instance encounters a fatal error.
        // The onend handler checks this to decide whether to restart.
        let fatalError = false;

        r.onresult = (event: any) => {
          console.log("[SpeechRecognition] onresult fired", {
            resultIndex: event.resultIndex,
            resultCount: event.results.length,
          });

          let interimTranscript = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const text = result[0]?.transcript || "";
            if (result.isFinal) {
              console.log("[SpeechRecognition] final chunk:", JSON.stringify(text));
              finalTranscriptRef.current += text;
            } else {
              interimTranscript += text;
            }
          }

          const combined = finalTranscriptRef.current + interimTranscript;
          console.log("[SpeechRecognition] sending transcript:", JSON.stringify(combined));
          onResultRef.current?.(combined);
        };

        r.onerror = (event: any) => {
          const errType = event.error;
          console.warn("[SpeechRecognition] error event:", errType, event.message || "");

          // "no-speech" is normal when user hasn't spoken yet — do NOT stop
          if (errType === "no-speech") return;
          // "aborted" means we called abort() from stopListening or cleanup — ignore
          if (errType === "aborted") return;

          // Mark THIS instance as having a fatal error (prevents onend from restarting)
          fatalError = true;
          userStoppedRef.current = true;
          recognitionRef.current = null;
          setIsListening(false);

          // Set user-friendly error message
          const friendly = ERROR_MESSAGES[errType];
          setLastError(friendly || `Speech recognition error: ${errType}. Please try again.`);
          console.error("[SpeechRecognition] fatal error, stopped:", errType);
        };

        r.onend = () => {
          console.log("[SpeechRecognition] onend", {
            fatalError,
            userStopped: userStoppedRef.current,
            restartCount: restartCountRef.current,
          });

          // If this instance already had a fatal error, don't restart
          if (fatalError) {
            setIsListening(false);
            return;
          }

          // If user stopped us, don't restart
          if (userStoppedRef.current) {
            setIsListening(false);
            return;
          }

          // Cooldown: if onend fired within MIN_COOLDOWN_MS of start, something is wrong.
          // This prevents rapid restart cycles when the browser fires onend before onerror.
          if (Date.now() - lastStartTime < MIN_COOLDOWN_MS) {
            console.warn("[SpeechRecognition] onend fired too quickly — stopping to prevent rapid cycle");
            userStoppedRef.current = true;
            recognitionRef.current = null;
            setIsListening(false);
            setLastError(
              "Microphone is not responding. Please check your microphone connection and browser permissions (look for the mic icon in your address bar)."
            );
            return;
          }

          // Normal restart: user didn't stop, no fatal error, cooldown passed
          if (restartCountRef.current < MAX_RESTARTS) {
            restartCountRef.current++;
            const fresh = createRecognition();
            if (fresh) {
              try {
                fresh.start();
                recognitionRef.current = fresh;
                lastStartTime = Date.now();
                console.log("[SpeechRecognition] restarted successfully, attempt", restartCountRef.current);
              } catch (e) {
                console.error("[SpeechRecognition] restart start() failed:", e);
                userStoppedRef.current = true;
                setIsListening(false);
                setLastError("Speech recognition failed to start. Please try again.");
              }
            } else {
              userStoppedRef.current = true;
              setIsListening(false);
              setLastError("Speech recognition is not supported on this browser.");
            }
          } else {
            setIsListening(false);
          }
        };

        // Additional diagnostic events
        r.onaudiostart = () => console.log("[SpeechRecognition] audio started");
        r.onaudioend = () => console.log("[SpeechRecognition] audio ended");
        r.onspeechstart = () => console.log("[SpeechRecognition] speech started");
        r.onspeechend = () => console.log("[SpeechRecognition] speech ended");

        return r;
      };

      const recognition = createRecognition();
      if (!recognition) return;

      try {
        recognition.start();
        recognitionRef.current = recognition;
        lastStartTime = Date.now();
        setIsListening(true);
        console.log("[SpeechRecognition] started successfully");
      } catch (e) {
        console.error("[SpeechRecognition] initial start() failed:", e);
        userStoppedRef.current = true;
        setIsListening(false);
        setLastError("Speech recognition failed to start. Please try again.");
      }
    },
    []
  );

  const stopListening = useCallback(() => {
    userStoppedRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    console.log("[SpeechRecognition] user stopped listening");
  }, []);

  const toggleListening = useCallback(
    (onResult: (text: string) => void) => {
      if (isListening) {
        stopListening();
      } else {
        startListening(onResult);
      }
    },
    [isListening, startListening, stopListening]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      userStoppedRef.current = true;
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  return { isListening, isSupported, lastError, toggleListening, stopListening };
}

// ─── Interview Content (needs Suspense for useSearchParams) ──────────────

function InterviewContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const resumeId = searchParams.get("resumeId");

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>("background");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interviewComplete, setInterviewComplete] = useState(false);
  const [transitioningTo, setTransitioningTo] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ── Auto-scroll ──

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // ── Start interview on mount — and on retry ──

  useEffect(() => {
    if (!resumeId) {
      setError("No resume provided. Please upload your resume first.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function init() {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch("/api/interview/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resumeId }),
        });

        const data = await res.json();

        if (cancelled) return;

        if (!res.ok) {
          throw new Error(data.error || data.detail || "Failed to start interview");
        }

        setSessionId(data.sessionId);
        setMessages([
          {
            id: data.message.id,
            role: "interviewer",
            content: data.message.content,
          },
        ]);
        setPhase(data.phase);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Something went wrong"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [resumeId, retryCount]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
    };
  }, []);

  // ── Show phase transition banner ──

  const showPhaseTransition = useCallback((label: string) => {
    setTransitioningTo(label);
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    transitionTimer.current = setTimeout(() => {
      setTransitioningTo(null);
    }, 3000);
  }, []);

  // ── Send message ──

  async function sendMessage(content: string) {
    if (!sessionId || !content.trim() || sending) return;

    const userMessage = content.trim();
    setInput("");

    // Optimistically add user message
    const tempId = `candidate-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "candidate", content: userMessage },
    ]);

    try {
      setSending(true);

      const res = await fetch("/api/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: userMessage }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send message");
      }

      // Add interviewer response
      setMessages((prev) => [
        ...prev,
        {
          id: data.message.id,
          role: "interviewer",
          content: data.message.content,
        },
      ]);

      // Handle phase transition
      if (data.phaseComplete && data.phase !== phase && data.phase !== "complete") {
        const label =
          PHASE_CONFIG[data.phase as Phase]?.label || data.phase;
        showPhaseTransition(label);
      }

      setPhase(data.phase);

      if (data.interviewComplete) {
        setInterviewComplete(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send message"
      );
      // Remove optimistically-added message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  // ── Handlers ──

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  // Auto-resize textarea
  function handleInputChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }

  function retry() {
    setError(null);
    setRetryCount((c) => c + 1);
  }

  // ── Render helpers ──

  if (!resumeId && !loading) {
    return (
      <EmptyState
        emoji="📄"
        message={error || "No resume provided."}
        action="Upload Resume"
        onAction={() => router.push("/")}
      />
    );
  }

  if (loading) {
    return <LoadingState message="Starting your interview..." />;
  }

  if (error && messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
        <span className="text-4xl">⚠️</span>
        <p className="max-w-sm text-center text-sm text-zinc-600 dark:text-zinc-400">
          {error}
        </p>
        <p className="text-xs text-zinc-400">
          Don&apos;t worry — you can try again or go back.
        </p>
        <div className="flex gap-3">
          <button
            onClick={retry}
            disabled={loading}
            className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
          <button
            onClick={() => router.push("/")}
            className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const phaseConfig = PHASE_CONFIG[phase] || { label: phase, step: 0 };
  const progressPercent =
    ((phaseConfig.step - 1) / (TOTAL_STEPS - 1)) * 100;

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-4xl flex-col px-4">
      {/* ── Phase header & progress ── */}
      <PhaseHeader
        phaseConfig={phaseConfig}
        progressPercent={progressPercent}
        interviewComplete={interviewComplete}
      />

      {/* ── Phase transition banner ── */}
      {transitioningTo && (
        <div className="animate-slideDown border-b border-blue-200 bg-blue-50 px-4 py-2.5 text-center text-sm font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/20 dark:text-blue-400">
          <span className="inline-flex items-center gap-2">
            <span>→</span>
            Moving to: <strong>{transitioningTo}</strong>
          </span>
        </div>
      )}

      {/* ── Chat messages ── */}
      <div className="flex-1 space-y-4 overflow-y-auto py-4">
        {messages.length === 0 && !sending ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-zinc-400">No messages yet.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
            />
          ))
        )}

        {/* Typing indicator */}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div className="mx-1 mb-2 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2 dark:border-red-900 dark:bg-red-950/20">
          <span className="text-xs text-red-700 dark:text-red-400">
            {error}
          </span>
          <button
            onClick={() => setError(null)}
            className="ml-2 text-xs font-medium text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Input / Complete ── */}
      {!interviewComplete ? (
        <InputArea
          input={input}
          sending={sending}
          onInputChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onSend={() => sendMessage(input)}
          inputRef={inputRef as React.RefObject<HTMLTextAreaElement>}
          onTranscript={(text) => {
            setInput(text);
            // Auto-resize textarea to fit the transcribed text
            requestAnimationFrame(() => {
              if (inputRef.current) {
                inputRef.current.style.height = "auto";
                inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 128)}px`;
              }
            });
          }}
        />
      ) : (
        <CompleteState
          sessionId={sessionId || undefined}
          onHome={() => router.push("/")}
        />
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────

function PhaseHeader({
  phaseConfig,
  progressPercent,
  interviewComplete,
}: {
  phaseConfig: { label: string; step: number };
  progressPercent: number;
  interviewComplete: boolean;
}) {
  return (
    <div className="border-b border-zinc-200 py-3 dark:border-zinc-800">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500">
            Phase {phaseConfig.step} of {TOTAL_STEPS - 1}
          </span>
          <span className="text-sm font-semibold">{phaseConfig.label}</span>
        </div>
        {interviewComplete && (
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
            Complete ✓
          </span>
        )}
      </div>
      {!interviewComplete && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-700 ease-out dark:bg-blue-500"
            style={{ width: `${Math.min(progressPercent, 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isCandidate = message.role === "candidate";

  return (
    <div className={`flex ${isCandidate ? "justify-end" : "justify-start"}`}>
      <div className="flex max-w-[80%] flex-col gap-1 sm:max-w-[70%]">
        {!isCandidate && (
          <span className="ml-1 text-xs font-medium text-zinc-400">
            Interviewer
          </span>
        )}
        <div
          className={`rounded-2xl px-4 py-3 ${
            isCandidate
              ? "rounded-br-sm bg-zinc-800 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "rounded-bl-sm border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          }`}
        >
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {message.content}
          </p>
        </div>
      </div>
    </div>
  );
}

function InputArea({
  input,
  sending,
  onInputChange,
  onKeyDown,
  onSend,
  inputRef,
  onTranscript,
}: {
  input: string;
  sending: boolean;
  onInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  onTranscript: (text: string) => void;
}) {
  const { isListening, isSupported, lastError, toggleListening } = useSpeechRecognition();

  return (
    <div className="border-t border-zinc-200 py-3 dark:border-zinc-800">
      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          value={input}
          onChange={onInputChange}
          onKeyDown={onKeyDown}
          placeholder={
            isListening
              ? "Listening..."
              : "Type your response..."
          }
          rows={1}
          disabled={sending}
          className="max-h-32 min-h-[2.75rem] flex-1 resize-none rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm placeholder-zinc-400 transition-colors focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:placeholder-zinc-500 dark:focus:border-zinc-400 dark:focus:ring-zinc-400"
        />

        {/* Voice input button */}
        {isSupported && (
          <button
            onClick={() => toggleListening(onTranscript)}
            disabled={sending}
            aria-label={isListening ? "Stop recording" : "Start voice input"}
            title={isListening ? "Stop recording" : "Speak your answer"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
              isListening
                ? "bg-red-500 text-white shadow-lg shadow-red-500/30 hover:bg-red-600"
                : "border border-zinc-300 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            } disabled:opacity-40`}
          >
            {isListening ? (
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span className="animate-pulse-record absolute h-4 w-4 rounded-full bg-red-400/60" />
                <span className="absolute h-2 w-2 rounded-full bg-white" />
              </span>
            ) : (
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 18.5A5.5 5.5 0 006.5 13v-1m11 1a5.5 5.5 0 01-5.5 5.5m0 0A5.5 5.5 0 017 13v-1m5 6.5V21m-3 0h6m-3-2.5V18m5.5-6a5.5 5.5 0 00-11 0"
                />
              </svg>
            )}
          </button>
        )}

        <button
          onClick={onSend}
          disabled={!input.trim() || sending}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition-colors hover:bg-zinc-700 active:bg-zinc-600 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:active:bg-zinc-400"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
            />
          </svg>
        </button>
      </div>
      {/* Speech recognition error banner */}
      {lastError && (
        <div className="mb-1 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/20">
          <span className="mt-0.5 shrink-0 text-xs">⚠️</span>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {lastError}
          </p>
        </div>
      )}
      <p className="mt-1 text-xs text-zinc-400">
        Press <kbd className="rounded border border-zinc-300 px-1 font-sans text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">Enter</kbd> to send ·{" "}
        <kbd className="rounded border border-zinc-300 px-1 font-sans text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">Shift+Enter</kbd> for new line
        {isSupported && (
          <>
            {" · "}
            <span className="text-zinc-500">
              🎤 {isListening ? "Recording — click mic to stop" : lastError ? "Click mic to retry" : "Click mic to speak"}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

function CompleteState({
  sessionId,
  onHome,
}: {
  sessionId: string | undefined;
  onHome: () => void;
}) {
  const [report, setReport] = useState<{
    phases: Array<{
      phase: string;
      score: number;
      metrics: Record<string, unknown>;
      label: string;
    }>;
    overallScore: number;
    summary: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchReport() {
      try {
        setLoading(true);
        setFetchError(null);

        const res = await fetch(
          `/api/interview/report?sessionId=${encodeURIComponent(sessionId!)}`
        );
        const data = await res.json();

        if (cancelled) return;

        if (!res.ok) {
          throw new Error(data.error || "Failed to load report");
        }

        setReport(data);
      } catch (err) {
        if (!cancelled) {
          setFetchError(
            err instanceof Error ? err.message : "Failed to load evaluation"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    // Small delay to ensure backend has finished evaluating
    const timer = setTimeout(fetchReport, 1500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sessionId]);

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600 dark:text-green-400";
    if (score >= 60) return "text-amber-600 dark:text-amber-400";
    return "text-red-600 dark:text-red-400";
  };

  const getScoreBarColor = (score: number) => {
    if (score >= 80) return "bg-green-500";
    if (score >= 60) return "bg-amber-500";
    return "bg-red-500";
  };

  return (
    <div className="border-t border-zinc-200 py-6 dark:border-zinc-800">
      <div className="mx-auto max-w-xl space-y-5">
        {/* Header */}
        <div className="text-center">
          <span className="text-4xl">🎉</span>
          <p className="mt-1 text-lg font-semibold">Interview Complete!</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Here is your evaluation report
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-4">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100" />
            <span className="ml-2 text-sm text-zinc-500">
              Generating your report...
            </span>
          </div>
        )}

        {/* Error */}
        {fetchError && !loading && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-center text-xs text-red-700 dark:border-red-900 dark:bg-red-950/20 dark:text-red-400">
            {fetchError}
          </div>
        )}

        {/* Report */}
        {report && !loading && (
          <>
            {/* Overall score */}
            <div className="text-center">
              <div
                className={`inline-flex items-baseline gap-1 ${getScoreColor(report.overallScore)}`}
              >
                <span className="text-4xl font-bold">
                  {report.overallScore}
                </span>
                <span className="text-lg font-medium">/100</span>
              </div>
              <p className="text-xs text-zinc-400">Overall Score</p>
            </div>

            {/* Summary */}
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {report.summary}
              </p>
            </div>

            {/* Per-phase breakdown */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Phase Breakdown
              </h3>
              {report.phases.map((phase) => (
                <div
                  key={phase.phase}
                  className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {phase.label}
                    </span>
                    <span
                      className={`text-sm font-semibold ${getScoreColor(phase.score)}`}
                    >
                      {phase.score}/100
                    </span>
                  </div>

                  {/* Score bar */}
                  <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${getScoreBarColor(phase.score)} transition-all duration-700`}
                      style={{ width: `${Math.min(phase.score, 100)}%` }}
                    />
                  </div>

                  {/* Metrics detail */}
                  <PhaseMetrics phase={phase.phase} metrics={phase.metrics} />
                </div>
              ))}
            </div>

            {/* Back button */}
            <div className="flex justify-center">
              <button
                onClick={onHome}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 active:bg-zinc-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                Back to Home
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                  />
                </svg>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PhaseMetrics({
  phase,
  metrics,
}: {
  phase: string;
  metrics: Record<string, unknown>;
}) {
  // Phase 2 & 3: Socratic depth
  if (phase === "deep_dive_1" || phase === "deep_dive_2") {
    return (
      <div className="flex flex-wrap gap-3 text-xs text-zinc-500">
        <span>
          Socrates Depth:{" "}
          <strong>{String(metrics.socrates_depth ?? "-")}/10</strong>
        </span>
        <span>
          Max Technical Depth:{" "}
          <strong>{String(metrics.max_depth ?? "-")}/10</strong>
        </span>
      </div>
    );
  }

  // Phase 4: Factual
  if (phase === "factual") {
    return (
      <div className="flex flex-wrap gap-3 text-xs text-zinc-500">
        <span>
          Questions Correct:{" "}
          <strong>
            {String(metrics.questions_correct ?? "-")}/
            {String(metrics.total_questions ?? "-")}
          </strong>
        </span>
      </div>
    );
  }

  // Phase 5: Behavioral
  if (phase === "behavioral") {
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
        <span>
          Proactiveness:{" "}
          <strong>{String(metrics.proactiveness_score ?? "-")}/10</strong>
        </span>
        <span>
          Vision:{" "}
          <strong>{String(metrics.visionary_score ?? "-")}/10</strong>
        </span>
        <span>
          Realism:{" "}
          <strong>{String(metrics.realistic_score ?? "-")}/10</strong>
        </span>
        <span>
          Teamwork:{" "}
          <strong>{String(metrics.teamwork_score ?? "-")}/10</strong>
        </span>
        <span>
          Follow-up Asked:{" "}
          <strong>
            {Boolean(metrics.follow_up_asked) ? "Yes" : "No"}
          </strong>
        </span>
      </div>
    );
  }

  // Phase 1: Background (not scored)
  if (phase === "background") {
    return (
      <p className="text-xs italic text-zinc-400">Not scored (introductory phase)</p>
    );
  }

  // Fallback
  return null;
}

function LoadingState({ message }: { message: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100" />
      <p className="text-sm text-zinc-500">{message}</p>
    </div>
  );
}

function EmptyState({
  emoji,
  message,
  action,
  onAction,
}: {
  emoji: string;
  message: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <span className="text-4xl">{emoji}</span>
      <p className="max-w-sm text-center text-sm text-zinc-600 dark:text-zinc-400">
        {message}
      </p>
      <button
        onClick={onAction}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 active:bg-zinc-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {action}
      </button>
    </div>
  );
}

// ─── Page export (wrapped in Suspense for useSearchParams) ────────────────

export default function InterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
          <span className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100" />
          <p className="text-sm text-zinc-500">Loading interview...</p>
        </div>
      }
    >
      <InterviewContent />
    </Suspense>
  );
}
