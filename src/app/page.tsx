"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";

export default function Home() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        setFile(acceptedFiles[0]);
        setError(null);
      }
    },
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    disabled: uploading || uploaded,
  });

  const handleUpload = async () => {
    if (!file) return;

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/resume/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      setResumeId(data.id);
      setField(data.field);
      setUploaded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setUploading(false);
    setUploaded(false);
    setResumeId(null);
    setField(null);
    setError(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
      {/* Hero */}
      <div className="mb-8 space-y-4">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Ace Your ML Engineering Interview
        </h1>
        <p className="mx-auto max-w-lg text-lg text-zinc-600 dark:text-zinc-400">
          Upload your resume and get interviewed by an AI that drills down into
          your projects using the Socratic method. Real questions. Real depth.
          Real feedback.
        </p>
      </div>

      {/* Upload zone */}
      <div className="w-full max-w-md">
        {!uploaded ? (
          <div className="space-y-4">
            <div
              {...getRootProps()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-8 transition-all ${
                isDragActive
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-950/20"
                  : "border-zinc-300 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-500"
              }`}
            >
              <input {...getInputProps()} />
              <div className="flex flex-col items-center gap-3">
                <span className="text-4xl">📄</span>
                {isDragActive ? (
                  <p className="text-sm text-blue-600 dark:text-blue-400">
                    Drop your resume here...
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-medium">
                      Drag & drop your resume PDF
                    </p>
                    <p className="text-xs text-zinc-500">or click to browse</p>
                  </>
                )}
              </div>
            </div>

            {file && (
              <div className="rounded-lg border border-zinc-200 bg-white p-4 text-left dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">📎</span>
                    <div>
                      <p className="max-w-[280px] truncate text-sm font-medium">
                        {file.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {(file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleUpload}
                    disabled={uploading}
                    className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                  >
                    {uploading ? "Parsing..." : "Start Interview"}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/20 dark:text-red-400">
                {error}
              </div>
            )}

            {uploading && (
              <div className="flex items-center justify-center gap-2 text-sm text-zinc-500">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100" />
                Parsing your resume with AI...
              </div>
            )}
          </div>
        ) : (
          /* Post-upload success state */
          <div className="rounded-xl border border-green-200 bg-green-50 p-6 dark:border-green-900 dark:bg-green-950/20">
            <div className="flex flex-col items-center gap-3">
              <span className="text-3xl">✅</span>
              <p className="font-medium text-green-800 dark:text-green-300">
                Resume parsed successfully!
              </p>
              {field && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Detected field: <span className="font-medium">{field}</span>
                </p>
              )}
              <div className="mt-2 flex gap-3">
                <button
                  onClick={handleReset}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Upload Different
                </button>
                <button
                  onClick={() =>
                    router.push(`/interview?resumeId=${resumeId}`)
                  }
                  className="rounded-lg bg-zinc-900 px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  Start Interview →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="mt-16 grid gap-6 sm:grid-cols-3">
        {steps.map((step) => (
          <div
            key={step.num}
            className="rounded-xl border border-zinc-200 bg-white p-5 text-left dark:border-zinc-800 dark:bg-zinc-900"
          >
            <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
              Step {step.num}
            </span>
            <h3 className="mt-1 font-semibold">{step.title}</h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const steps = [
  {
    num: 1,
    title: "Upload Resume",
    description:
      "We parse your resume using AI to understand your background, projects, and skills.",
  },
  {
    num: 2,
    title: "Get Interviewed",
    description:
      "5 phases of questioning — from background to technical deep-dives to behavioral.",
  },
  {
    num: 3,
    title: "Receive Report",
    description:
      "Get a detailed evaluation with scores, transcript, and actionable feedback.",
  },
];
