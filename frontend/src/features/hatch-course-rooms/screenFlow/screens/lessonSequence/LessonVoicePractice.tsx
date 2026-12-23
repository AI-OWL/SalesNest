"use client";

import { useCallback, useState } from "react";
import { Mic } from "lucide-react";
import { authFetch } from "@/lib/api/authFetch";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";
import { ModulePracticeVoiceSession } from "../ModulePracticeVoiceSession";
import type { LessonOpenPracticeStep } from "../../screenFlowTypes";

export function LessonVoicePractice({
  moduleId,
  blockId,
  step,
  preview,
  onTranscript,
}: {
  moduleId: string;
  blockId: string;
  step: LessonOpenPracticeStep;
  preview: boolean;
  onTranscript: (text: string) => void;
}) {
  const [phase, setPhase] = useState<"brief" | "voice" | "done">("brief");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const transcript = useVoiceSessionStore((s) => s.transcript);

  const start = useCallback(async () => {
    if (preview || starting) return;
    setStarting(true);
    setError(null);
    try {
      const res = await authFetch<{ session_id: string }>(
        `/api/hatch/learn/modules/${moduleId}/lessons/${blockId}/practice-voice-session`,
        { method: "POST" },
      );
      if (res.error || !res.data?.session_id) {
        throw new Error(res.error || "Could not start the practice conversation");
      }
      setSessionId(res.data.session_id);
      setPhase("voice");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the practice conversation");
    } finally {
      setStarting(false);
    }
  }, [blockId, moduleId, preview, starting]);

  const finish = useCallback(() => {
    const spoken = transcript
      .filter((entry) => entry.role === "user")
      .map((entry) => entry.content.trim())
      .filter(Boolean)
      .join(" ");
    setPhase("done");
    setSessionId(null);
    if (spoken) onTranscript(spoken);
  }, [onTranscript, transcript]);

  if (phase === "voice" && sessionId && !preview) {
    return (
      <div className="mb-6 min-h-[min(72vh,640px)] overflow-hidden rounded-2xl border border-[color:var(--line2)]">
        <ModulePracticeVoiceSession
          sessionId={sessionId}
          onSessionFinished={finish}
          onAbort={() => {
            setSessionId(null);
            setPhase("brief");
          }}
        />
      </div>
    );
  }

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
      <div className="border-b border-[color:var(--line2)] px-5 py-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">
          AI voice practice
        </p>
        <h2 className="mt-1 text-[1.15rem] font-semibold tracking-tight text-[color:var(--t1)]">
          {step.title || "Customer conversation"}
        </h2>
      </div>
      {step.scenario ? (
        <div className="px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Customer</p>
          <p className="mt-2 text-[1.02rem] leading-relaxed text-[color:var(--t1)]">“{step.scenario}”</p>
        </div>
      ) : null}
      {step.criteria.length > 0 ? (
        <div className="border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3">
          <p className="mb-1.5 text-xs font-medium text-[color:var(--t3)]">AI will evaluate</p>
          <ul className="space-y-1">
            {step.criteria.map((item) => (
              <li key={item} className="text-sm text-[color:var(--t2)]">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--line2)] px-5 py-4">
        <button
          type="button"
          onClick={() => void start()}
          disabled={preview || starting || phase === "done"}
          className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mic className="h-4 w-4" aria-hidden />
          {preview ? "Voice practice starts for assigned reps" : starting ? "Starting…" : phase === "done" ? "Conversation finished" : "Start practice conversation"}
        </button>
        {phase === "done" ? (
          <p className="text-sm text-[color:var(--t2)]">Your spoken answer is ready for feedback.</p>
        ) : (
          <p className="text-sm text-[color:var(--t2)]">Speak with the customer, then review the feedback.</p>
        )}
      </div>
      {error ? <p className="px-5 pb-4 text-sm text-[color:var(--r)]">{error}</p> : null}
    </section>
  );
}
