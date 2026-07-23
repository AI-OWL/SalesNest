"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, Mic } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { authFetch } from "@/lib/api/authFetch";
import { resolveHatchModuleId } from "@/lib/hatch/resolveHatchModuleId";
import { cn } from "@/lib/utils";
import type { ModuleAssessmentScreen } from "../screenFlowTypes";
import { setModuleAssessmentSessionId } from "../../progressStorage";
import { clearAssessmentQueryParams } from "../clearAssessmentQueryParams";
import { ModuleAssessmentVoiceSession } from "./ModuleAssessmentVoiceSession";

const fontApp = "var(--font-app)";

/** Shell chrome phases for footer Continue / mic gate. */
export type ModuleAssessmentUiPhase = "brief" | "mic" | "session" | "complete";

function AmbientBg() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse 90% 60% at 50% 110%, hsl(var(--hatch-flow-accent) / 0.07) 0%, transparent 50%),
          radial-gradient(ellipse 70% 50% at 50% -10%, hsl(var(--destructive) / 0.06) 0%, transparent 45%),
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

interface VoiceSessionRes {
  session_id: string;
  module_title: string;
  passing_score: number;
}

export interface ModuleAssessmentProps {
  screen: ModuleAssessmentScreen;
  onComplete: () => void;
  /** Hatch module UUID — pass from flow so start works when URL path does not include `/hatch/learn/modules/...`. */
  moduleId?: string;
  /**
   * When the in-module voice call ends, parent stores session id and advances to the report screen
   * (no `router.replace` query round-trip).
   */
  onAssessmentCallFinished?: (sessionId: string) => void;
  /** Admin editor: show brief UI without starting a voice session. */
  preview?: boolean;
  /** Register start-call so footer Continue matches the in-screen Start assessment button. */
  onRegisterStartCall?: (start: (() => void) | null) => void;
  /**
   * Register leave/abort while mic gate or live call is up so footer Back
   * can hangUp + return to briefing instead of only changing the flow index.
   */
  onRegisterAbort?: (abort: (() => void) | null) => void;
  /** Brief / mic / live / done — parent hides Continue during mic allow. */
  onUiPhaseChange?: (phase: ModuleAssessmentUiPhase) => void;
}

function ModuleAssessmentInner({
  screen,
  onComplete,
  moduleId: moduleIdProp,
  onAssessmentCallFinished,
  preview = false,
  onRegisterStartCall,
  onRegisterAbort,
  onUiPhaseChange,
}: ModuleAssessmentProps) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const assessmentDone = searchParams.get("assessment_done") === "true";
  const sessionIdFromUrl = searchParams.get("session_id")?.trim() || "";
  const autoAdvancedRef = useRef(false);

  // Paint with "complete" before any Continue/auto-advance effect can treat this as a fresh brief.
  useLayoutEffect(() => {
    if (!onUiPhaseChange) return;
    if (assessmentDone) onUiPhaseChange("complete");
  }, [assessmentDone, onUiPhaseChange]);

  useEffect(() => {
    if (preview) return;
    if (!assessmentDone || !sessionIdFromUrl || autoAdvancedRef.current) return;
    autoAdvancedRef.current = true;
    // Advance to the report with the session id — never via footer Continue (that
    // would still see phase "brief" and restart the call).
    if (onAssessmentCallFinished) {
      onAssessmentCallFinished(sessionIdFromUrl);
      clearAssessmentQueryParams(router);
    } else {
      onComplete();
    }
  }, [
    preview,
    assessmentDone,
    sessionIdFromUrl,
    onAssessmentCallFinished,
    onComplete,
    router,
  ]);

  const moduleId = useMemo(
    () =>
      resolveHatchModuleId({
        moduleIdProp,
        pathname,
        searchParams,
      }),
    [moduleIdProp, pathname, searchParams],
  );

  const p = screen.payload;
  const scenarioTitle = p.scenarioTitle?.trim() || "Voice assessment";
  const prospectName = p.prospectName?.trim() || "Prospect";
  const prospectRole = p.prospectRole?.trim() || "";
  const scenarioBrief =
    p.scenarioBrief?.trim() ||
    "You are the sales rep. Hatch plays a realistic prospect — apply what you learned in this module.";
  const durationSec = typeof p.durationSeconds === "number" ? p.durationSeconds : 180;
  const durationLabel =
    durationSec >= 60 ? `${Math.round(durationSec / 60)} min call` : `${durationSec}s call`;

  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** In-module voice (same engine as /training) — no navigation to Training Hub. */
  const [voicePhase, setVoicePhase] = useState<"brief" | "voice">("brief");
  const [voiceSessionId, setVoiceSessionId] = useState<string | null>(null);
  const voiceSessionIdRef = useRef<string | null>(null);
  const [micPermission, setMicPermission] = useState<"pending" | "denied" | "granted">("pending");
  const postingRef = useRef(false);
  const voicePhaseRef = useRef<"brief" | "voice">("brief");
  voicePhaseRef.current = voicePhase;

  const startCall = useCallback(async () => {
    if (preview) return;
    if (!moduleId) {
      setError("Could not resolve module from the URL.");
      return;
    }
    if (postingRef.current || voicePhaseRef.current === "voice") return;
    postingRef.current = true;
    setError(null);
    setPosting(true);
    try {
      const r = await authFetch<VoiceSessionRes>(
        `/api/hatch/learn/modules/${moduleId}/voice-session`,
        { method: "POST" },
      );
      if (r.error || !r.data?.session_id) {
        throw new Error(r.error || "Could not start session");
      }
      const sid = r.data.session_id.trim();
      voiceSessionIdRef.current = sid;
      setVoiceSessionId(sid);
      // Persist immediately so mentor debrief survives remount / Continue after the call.
      if (moduleId && sid) setModuleAssessmentSessionId(moduleId, sid);
      setMicPermission("pending");
      setVoicePhase("voice");
    } catch (e) {
      setError((e as Error).message || "Something went wrong");
    } finally {
      postingRef.current = false;
      setPosting(false);
    }
  }, [preview, moduleId]);

  const startCallRef = useRef(startCall);
  startCallRef.current = startCall;

  useEffect(() => {
    if (!onRegisterStartCall) return;
    if (assessmentDone) {
      onRegisterStartCall(null);
      return;
    }
    const start = () => {
      void startCallRef.current();
    };
    onRegisterStartCall(start);
    return () => onRegisterStartCall(null);
  }, [onRegisterStartCall, assessmentDone]);

  const handleVoiceAbort = useCallback(() => {
    // Hang-up is owned by ModuleAssessmentVoiceSession.handleExit (registered abort).
    // This only restores the briefing UI after a clean leave.
    voiceSessionIdRef.current = null;
    setVoiceSessionId(null);
    setMicPermission("pending");
    setVoicePhase("brief");
  }, []);

  useEffect(() => {
    if (!onUiPhaseChange) return;
    if (assessmentDone) {
      onUiPhaseChange("complete");
      return;
    }
    if (voicePhase === "voice") {
      onUiPhaseChange(micPermission === "granted" ? "session" : "mic");
      return;
    }
    onUiPhaseChange("brief");
  }, [onUiPhaseChange, assessmentDone, voicePhase, micPermission]);

  const handleVoiceSessionFinished = useCallback(() => {
    const sid = (voiceSessionIdRef.current ?? voiceSessionId ?? "").trim();
    if (!sid) {
      onComplete();
      return;
    }
    if (onAssessmentCallFinished) {
      onAssessmentCallFinished(sid);
      return;
    }
    const pathOnly = pathname.split("?")[0] || pathname;
    if (pathOnly) {
      router.replace(`${pathOnly}?assessment_done=true&session_id=${encodeURIComponent(sid)}`);
    } else {
      onComplete();
    }
  }, [pathname, router, onComplete, onAssessmentCallFinished, voiceSessionId]);

  const handleMicPermissionChange = useCallback(
    (state: "pending" | "denied" | "granted") => {
      setMicPermission(state);
    },
    [],
  );

  if (assessmentDone && sessionIdFromUrl) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <AmbientBg />
        <Loader2 className="relative z-10 h-10 w-10 animate-spin text-[var(--sn-red)]" />
        <p className="relative z-10 mt-4 text-sm text-muted-foreground">Opening your assessment report…</p>
      </motion.div>
    );
  }

  if (voicePhase === "voice" && voiceSessionId && !assessmentDone) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden" style={{ fontFamily: fontApp }}>
        <ModuleAssessmentVoiceSession
          sessionId={voiceSessionId}
          onSessionFinished={handleVoiceSessionFinished}
          onAbort={handleVoiceAbort}
          onMicPermissionChange={handleMicPermissionChange}
          onRegisterAbort={onRegisterAbort}
        />
      </div>
    );
  }

  if (assessmentDone) {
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
            Assessment complete
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Your scored report will appear in History like other training calls.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ fontFamily: fontApp }}
    >
      <AmbientBg />
      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 overflow-y-auto px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <span className="inline-flex items-center rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[var(--sn-red)]">
            Module assessment
          </span>
          <h1 className="mt-3 text-xl font-black leading-tight tracking-tight text-foreground sm:text-2xl">
            {scenarioTitle}
          </h1>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]/95 px-4 py-3 shadow-[0_8px_24px_-18px_rgba(0,0,0,0.5)] backdrop-blur-sm">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)]",
              "bg-[color:var(--s2)] text-sm font-black text-[color:var(--t1)]",
            )}
          >
            {prospectInitials(prospectName)}
          </div>
          <div className="min-w-0 flex-1 text-left">
            <div className="truncate text-[15px] font-bold text-foreground">{prospectName}</div>
            <div className="truncate text-xs text-[color:var(--t2)]">{prospectRole}</div>
          </div>
          <span className="shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
            {durationLabel}
          </span>
        </div>

        <div
          className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]/95 p-4 text-left shadow-[0_8px_24px_-18px_rgba(0,0,0,0.5)] backdrop-blur-sm sm:p-5"
          style={{ borderLeftWidth: 4, borderLeftColor: "hsl(var(--destructive) / 0.85)" }}
        >
          <p className="text-[10px] font-black uppercase tracking-widest text-[color:var(--t2)]">
            Situation
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]/90">{scenarioBrief}</p>
        </div>

        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-3 pb-4 pt-2">
          <Button
            size="lg"
            disabled={posting || preview}
            className="h-14 w-full rounded-2xl bg-[var(--sn-red)] text-base font-black tracking-wide text-white shadow-[0_12px_32px_-10px_rgba(45,212,191,0.5)] hover:bg-[var(--sn-red-hover)]"
            onClick={() => void startCall()}
          >
            {posting ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Starting…
              </>
            ) : (
              <>
                <Mic className="mr-2 h-5 w-5" />
                Start assessment call
              </>
            )}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

export function ModuleAssessment(props: ModuleAssessmentProps) {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[40vh] flex-1 items-center justify-center bg-background"
          style={{ fontFamily: fontApp }}
        >
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ModuleAssessmentInner {...props} />
    </Suspense>
  );
}
