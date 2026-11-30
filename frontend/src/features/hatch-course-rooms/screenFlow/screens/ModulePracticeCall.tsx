"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { authFetch } from "@/lib/api/authFetch";
import { resolveHatchModuleId } from "@/lib/hatch/resolveHatchModuleId";
import { cn } from "@/lib/utils";
import type { ModulePracticeCallScreen } from "../screenFlowTypes";
import { ModulePracticeVoiceSession } from "./ModulePracticeVoiceSession";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";

const fontApp = "var(--font-app)";

export type ModulePracticeUiPhase = "brief" | "mic" | "session" | "complete";

interface VoiceSessionRes {
  session_id: string;
  module_title: string;
}

export interface ModulePracticeCallProps {
  screen: ModulePracticeCallScreen;
  onComplete: () => void;
  moduleId?: string;
  preview?: boolean;
  onRegisterStartCall?: (start: (() => void) | null) => void;
  onRegisterAbort?: (abort: (() => void) | null) => void;
  onUiPhaseChange?: (phase: ModulePracticeUiPhase) => void;
  onPracticeCallFinished?: () => void;
}

function cleanCopy(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function ModulePracticeCall({
  screen,
  onComplete,
  moduleId: moduleIdProp,
  preview = false,
  onRegisterStartCall,
  onRegisterAbort,
  onUiPhaseChange,
  onPracticeCallFinished,
}: ModulePracticeCallProps) {
  const p = screen.payload;
  const moduleId = moduleIdProp?.trim() || "";
  const scenarioTitle = cleanCopy(p.scenarioTitle || "Supervised practice");
  const prospectName = p.prospectName?.trim() || "Prospect";
  const prospectRole = cleanCopy(p.prospectRole || "");
  const scenarioBrief = cleanCopy(
    p.scenarioBrief ||
      "Practice this module with a cooperative AI buyer. This call is not scored.",
  );

  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voicePhase, setVoicePhase] = useState<"brief" | "voice" | "done">("brief");
  const [voiceSessionId, setVoiceSessionId] = useState<string | null>(null);
  const voiceSessionIdRef = useRef<string | null>(null);
  const [micPermission, setMicPermission] = useState<"pending" | "denied" | "granted">("pending");
  const postingRef = useRef(false);
  const finishedRef = useRef(false);

  const transcript = useVoiceSessionStore((s) => s.transcript);

  const startCall = useCallback(async () => {
    if (preview) return;
    if (!moduleId) {
      setError("Could not resolve module.");
      return;
    }
    if (postingRef.current || voicePhase === "voice") return;
    postingRef.current = true;
    setError(null);
    setPosting(true);
    try {
      const r = await authFetch<VoiceSessionRes>(
        `/api/hatch/learn/modules/${moduleId}/practice-voice-session`,
        { method: "POST" },
      );
      if (r.error || !r.data?.session_id) {
        const msg = (r.error || "").trim();
        if (r.status === 404 && (!msg || msg === "Not Found")) {
          throw new Error(
            "Supervised practice is not available yet for this module. Ask an admin to finish generating the practice call block.",
          );
        }
        throw new Error(msg || "Could not start practice session");
      }
      const sid = r.data.session_id.trim();
      voiceSessionIdRef.current = sid;
      setVoiceSessionId(sid);
      setMicPermission("pending");
      setVoicePhase("voice");
    } catch (e) {
      setError((e as Error).message || "Something went wrong");
    } finally {
      postingRef.current = false;
      setPosting(false);
    }
  }, [preview, moduleId, voicePhase]);

  const startCallRef = useRef(startCall);
  startCallRef.current = startCall;

  useEffect(() => {
    if (!onRegisterStartCall) return;
    onRegisterStartCall(() => void startCallRef.current());
    return () => onRegisterStartCall(null);
  }, [onRegisterStartCall]);

  useEffect(() => {
    if (!onUiPhaseChange) return;
    if (voicePhase === "done") {
      onUiPhaseChange("complete");
      return;
    }
    if (voicePhase === "voice") {
      onUiPhaseChange(micPermission === "granted" ? "session" : "mic");
      return;
    }
    onUiPhaseChange("brief");
  }, [onUiPhaseChange, voicePhase, micPermission]);

  const handleVoiceAbort = useCallback(() => {
    voiceSessionIdRef.current = null;
    setVoiceSessionId(null);
    setMicPermission("pending");
    setVoicePhase("brief");
  }, []);

  const handleVoiceSessionFinished = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setVoicePhase("done");
    onPracticeCallFinished?.();
  }, [onPracticeCallFinished]);

  if (voicePhase === "voice" && voiceSessionId && !preview) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden" style={{ fontFamily: fontApp }}>
        <ModulePracticeVoiceSession
          sessionId={voiceSessionId}
          onSessionFinished={handleVoiceSessionFinished}
          onAbort={handleVoiceAbort}
          onMicPermissionChange={setMicPermission}
          onRegisterAbort={onRegisterAbort}
        />
      </div>
    );
  }

  if (voicePhase === "done") {
    const userTurns = transcript.filter((t) => t.role === "user").length;
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-12 text-center sm:px-6">
          <CheckCircle2 className="h-14 w-14 text-emerald-400" />
          <h1 className="mt-6 text-2xl font-black tracking-tight text-foreground">Practice complete</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            {userTurns > 0
              ? `You had ${userTurns} speaking turn${userTurns === 1 ? "" : "s"}. Coaching hints land in the next phase; certification is next when you are ready.`
              : "Call ended. Continue to module certification when you are ready."}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ fontFamily: fontApp }}
    >
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col overflow-y-auto px-5 py-10 sm:px-6 sm:py-12">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
          Supervised practice
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-foreground">{scenarioTitle}</h1>
        {preview ? (
          <>
            <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
              Preview — voice disabled. Continue to skim the flow.
            </p>
            <div className="mt-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                Sample coach hints
              </p>
              <ul className="mt-3 space-y-2 text-sm text-[color:var(--t1)]">
                <li className="rounded-lg border border-[color:var(--blue)]/35 bg-[color:var(--blue)]/8 px-3 py-2 font-medium">
                  Good — you acknowledged her bill worry before pitching.
                </li>
                <li className="rounded-lg border border-[color:var(--line2)] px-3 py-2 text-[color:var(--t2)]">
                  Try asking what monthly number she compares this to.
                </li>
              </ul>
            </div>
          </>
        ) : null}
        <div className="mt-6 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 text-left shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Buyer</p>
          <p className="mt-1 text-lg font-bold text-[color:var(--t1)]">{prospectName}</p>
          {prospectRole ? (
            <p className="text-sm text-[color:var(--t2)]">{prospectRole}</p>
          ) : null}
        </div>
        <p className="mt-6 text-sm leading-relaxed text-[color:var(--t1)]">{scenarioBrief}</p>
        {Array.isArray(p.responsePattern) && p.responsePattern.length > 0 ? (
          <ul className="mt-4 space-y-2 text-sm text-[color:var(--t2)]">
            {p.responsePattern.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-[color:var(--blue)]">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {error ? <p className="mt-4 text-sm text-red-500">{error}</p> : null}
        {!preview && (
          <div className="mt-8">
            <button
              type="button"
              disabled={posting}
              onClick={() => void startCall()}
              className={cn(
                "w-full rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sm font-semibold text-white",
                "disabled:opacity-60",
              )}
            >
              {posting ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Starting…
                </span>
              ) : (
                "Start practice call"
              )}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}