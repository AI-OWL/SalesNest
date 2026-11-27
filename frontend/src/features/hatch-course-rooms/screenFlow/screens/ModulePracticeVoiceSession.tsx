"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useLiveKitVoiceCall } from "@/features/voice/useLiveKitVoiceCall";
import { setLiveKitMicrophoneEnabled } from "@/features/voice/livekit/liveKitVoiceTransport";
import { primeCallRecording } from "@/features/voice/livekit/callRecorder";
import { abandonTrainingSession } from "@/features/training/api";
import { Button } from "@/components/ui/button";
import {
  MicPermissionPrompt,
  MicPermissionShell,
  VoiceSessionConnecting,
} from "@/features/training/components/MicPermissionPrompt";
import { MeetStyleCallSurface } from "@/features/voice/components/MeetStyleCallSurface";
import { useVoiceSessionStore, type CoachHintEntry } from "@/store/voiceSessionStore";
import { cn } from "@/lib/utils";

export interface ModulePracticeVoiceSessionProps {
  sessionId: string;
  onSessionFinished: () => void;
  onAbort: () => void;
  onMicPermissionChange?: (state: "pending" | "denied" | "granted") => void;
  onRegisterAbort?: (abort: (() => void) | null) => void;
}

function CoachHintsPanel({
  hints,
  coachSpeakEnabled,
  onToggleCoachSpeak,
}: {
  hints: CoachHintEntry[];
  coachSpeakEnabled: boolean;
  onToggleCoachSpeak: () => void;
}) {
  const latest = hints.length ? hints[hints.length - 1] : null;
  const older = hints.length > 1 ? hints.slice(0, -1).reverse() : [];

  return (
    <aside className="hidden w-[min(100%,280px)] shrink-0 flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] lg:flex">
      <div className="border-b border-[color:var(--line2)] px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
          Coach
        </p>
        <p className="mt-0.5 text-xs text-[color:var(--t2)]">Between turns — not scored</p>
        <button
          type="button"
          onClick={onToggleCoachSpeak}
          className="mt-2 text-xs font-medium text-[color:var(--t1)] underline-offset-2 hover:underline"
        >
          {coachSpeakEnabled ? "Mute coach voice" : "Read hints aloud"}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {latest ? (
          <div className="rounded-xl border border-[color:var(--blue)]/35 bg-[color:var(--blue)]/8 px-3 py-2.5">
            <p className="text-sm font-medium leading-snug text-[color:var(--t1)]">{latest.content}</p>
          </div>
        ) : (
          <p className="text-sm text-[color:var(--t2)]">Hints appear after you speak.</p>
        )}
        {older.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {older.map((h) => (
              <li
                key={`${h.turn_index}-${h.receivedAt}`}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--bg)] px-3 py-2 text-xs text-[color:var(--t2)]"
              >
                {h.content}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </aside>
  );
}

export function ModulePracticeVoiceSession({
  sessionId,
  onSessionFinished,
  onAbort,
  onMicPermissionChange,
  onRegisterAbort,
}: ModulePracticeVoiceSessionProps) {
  const { getToken } = useAuthStore();
  const coachHints = useVoiceSessionStore((s) => s.coachHints);
  const clearCoachHints = useVoiceSessionStore((s) => s.clearCoachHints);
  const [coachSpeakEnabled, setCoachSpeakEnabled] = useState(false);
  const lastSpokenRef = useRef<string | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [micPermission, setMicPermission] = useState<"pending" | "denied" | "granted">("pending");
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const sessionEndedRef = useRef(false);
  const connectedOnceRef = useRef(false);

  useEffect(() => {
    onMicPermissionChange?.(micPermission);
  }, [micPermission, onMicPermissionChange]);

  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    userSpeechActive,
    personaName,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId,
    enabled: Boolean(token) && micPermission === "granted",
    onSessionSummary: () => {
      if (sessionEndedRef.current) return;
      sessionEndedRef.current = true;
      onSessionFinished();
    },
  });

  useEffect(() => {
    clearCoachHints();
    reset();
    sessionEndedRef.current = false;
    connectedOnceRef.current = false;
    setIsEnding(false);
    return () => reset();
  }, [sessionId, reset, clearCoachHints]);

  useEffect(() => {
    if (isConnected) connectedOnceRef.current = true;
  }, [isConnected]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const t = await getToken();
      if (!cancelled) setToken(t);
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  useEffect(() => {
    if (isConnected) {
      const interval = setInterval(() => setSessionTime((p) => p + 1), 1000);
      return () => clearInterval(interval);
    }
  }, [isConnected]);

  useEffect(() => {
    void setLiveKitMicrophoneEnabled(!isMuted);
  }, [isMuted, isConnected]);

  const latestHint = coachHints.length ? coachHints[coachHints.length - 1] : null;
  useEffect(() => {
    if (!coachSpeakEnabled || !latestHint) return;
    if (isAISpeaking || isAIThinking || userSpeechActive) return;
    const key = `${latestHint.turn_index}:${latestHint.content}`;
    if (lastSpokenRef.current === key) return;
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    lastSpokenRef.current = key;
    const utter = new SpeechSynthesisUtterance(latestHint.content);
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }, [coachSpeakEnabled, latestHint, isAISpeaking, isAIThinking, userSpeechActive]);

  const handleAllowMicrophoneAndJoin = useCallback(async () => {
    primeCallRecording();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission("granted");
    } catch {
      setMicPermission("denied");
    }
  }, []);

  const handleEndSession = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    setIsEnding(true);
    hangUp();
    onSessionFinished();
  }, [hangUp, onSessionFinished]);

  const handleExit = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    const neverConnected = !connectedOnceRef.current;
    hangUp();
    reset();
    clearCoachHints();
    if (neverConnected && sessionId) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    onAbort();
  }, [hangUp, reset, onAbort, sessionId, clearCoachHints]);

  useEffect(() => {
    if (!onRegisterAbort) return;
    onRegisterAbort(handleExit);
    return () => onRegisterAbort(null);
  }, [onRegisterAbort, handleExit]);

  const toggleMute = useCallback(() => setIsMuted((p) => !p), []);

  if (!token) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4">
        <div className="mb-6 h-16 w-16 animate-spin rounded-full border-4 border-[color:var(--blue)]/25 border-t-[color:var(--blue)]" />
        <h2 className="mb-2 text-lg font-semibold text-foreground">Signing in…</h2>
      </div>
    );
  }

  if (micPermission === "pending") {
    return (
      <MicPermissionShell>
        <MicPermissionPrompt
          state="pending"
          onAllow={handleAllowMicrophoneAndJoin}
          onBack={handleExit}
          backLabel="Back to briefing"
        />
      </MicPermissionShell>
    );
  }

  if (micPermission === "denied") {
    return (
      <MicPermissionShell>
        <MicPermissionPrompt
          state="denied"
          onAllow={handleAllowMicrophoneAndJoin}
          onRetry={() => setMicPermission("pending")}
          onBack={handleExit}
          backLabel="Back to briefing"
        />
      </MicPermissionShell>
    );
  }

  if (!connectionError && (!isConnected || !isWsReady)) {
    return <VoiceSessionConnecting label="Connecting…" />;
  }

  if (connectionError) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4">
        <p className="text-sm text-muted-foreground">{connectionError}</p>
        <Button className="mt-4" onClick={handleExit}>
          Back to briefing
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-row overflow-hidden">
      <div className="min-w-0 flex-1">
        <MeetStyleCallSurface
          personaName={personaName ?? "Prospect"}
          sessionTime={sessionTime}
          sessionCallDirection={sessionCallDirection}
          sessionTrainingCase={sessionTrainingCase}
          meetingLabel="Supervised practice"
          frustrationCallLost={frustrationCallLost}
          userSpeechActive={userSpeechActive}
          isAIThinking={isAIThinking}
          isAISpeaking={isAISpeaking}
          isMuted={isMuted}
          isConnected={isConnected}
          isEnding={isEnding}
          onToggleMute={toggleMute}
          onEndCall={handleEndSession}
          onExit={handleExit}
          exitLabel="Leave"
        />
      </div>
      <CoachHintsPanel
        hints={coachHints}
        coachSpeakEnabled={coachSpeakEnabled}
        onToggleCoachSpeak={() => setCoachSpeakEnabled((v) => !v)}
      />
      {coachHints.length > 0 ? (
        <div
          className={cn(
            "border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 lg:hidden",
            "absolute bottom-0 left-0 right-0",
          )}
        >
          <p className="text-xs font-semibold text-[color:var(--blue)]">Coach</p>
          <p className="text-sm text-[color:var(--t1)]">{latestHint?.content}</p>
        </div>
      ) : null}
    </div>
  );
}