"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { authFetch } from "@/lib/api/authFetch";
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

function AmbientBg() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse 80% 55% at 50% -5%, color-mix(in oklab, var(--blue) 10%, transparent) 0%, transparent 55%),
          radial-gradient(ellipse 70% 45% at 80% 100%, color-mix(in oklab, var(--blue) 6%, transparent) 0%, transparent 50%),
          hsl(var(--background))
        `,
      }}
    />
  );
}

function prospectInitials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return `${p[0][0] ?? ""}${p[p.length - 1][0] ?? ""}`.toUpperCase() || "?";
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
      <div
        className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp, minHeight: "min(72vh, 640px)" }}
      >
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
        <AmbientBg />
        <div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center px-4 py-12 text-center sm:px-6">
          <CheckCircle2 className="h-14 w-14 text-emerald-400" />
          <h1 className="mt-6 text-2xl font-black tracking-tight text-foreground sm:text-3xl">
            Practice complete
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            {userTurns > 0
              ? `You had ${userTurns} speaking turn${userTurns === 1 ? "" : "s"}. Continue when you are ready for your scored certification call.`
              : "Call ended. Continue to your module certification when you are ready."}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ fontFamily: fontApp }}
    >
      <AmbientBg />
      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col overflow-y-auto px-5 py-10 sm:px-6 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.35 }}
        >
          <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
            Supervised practice
          </p>
          <h1 className="mt-2.5 text-[1.35rem] font-bold leading-[1.25] tracking-tight text-foreground sm:text-[1.6rem]">
            {scenarioTitle}
          </h1>
          {preview ? (
            <p className="mt-4 text-sn-sm text-[color:var(--t3)]">
              Editor preview — voice starts from Review as learner, not here.
            </p>
          ) : null}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.35 }}
          className="mt-8 flex items-center gap-3.5"
        >
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
              "bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-sm font-bold tracking-wide",
              "text-[color:var(--blue)]",
            )}
          >
            {prospectInitials(prospectName)}
          </div>
          <div className="min-w-0 flex-1 text-left">
            <div className="truncate text-sn-base font-semibold text-foreground">{prospectName}</div>
            {prospectRole ? (
              <div className="truncate text-sn-sm text-[color:var(--t2)]">{prospectRole}</div>
            ) : null}
          </div>
          <span className="shrink-0 text-sn-xs font-medium text-[color:var(--blue)]">Coach on</span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18, duration: 0.35 }}
          className="mt-8 text-left"
        >
          <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
            Situation
          </p>
          <p className="mt-3 text-sn-base leading-[1.7] text-[color:var(--t1)]">{scenarioBrief}</p>
        </motion.div>

        {Array.isArray(p.responsePattern) && p.responsePattern.length > 0 ? (
          <motion.ul
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22, duration: 0.35 }}
            className="mt-6 space-y-2 text-sn-sm text-[color:var(--t2)]"
          >
            {p.responsePattern.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-[color:var(--blue)]">•</span>
                <span>{line}</span>
              </li>
            ))}
          </motion.ul>
        ) : null}

        {error ? (
          <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        {!preview ? (
          <div className="mt-8 lg:hidden">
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
        ) : null}
      </div>
    </motion.div>
  );
}