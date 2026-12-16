'use client';

/**
 * In-module voice surface for Hatch module_assessment — LiveKit WebRTC (same stack as Training Hub).
 * Live call chrome: MeetStyleCallSurface (shared with Training Hub).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useLiveKitVoiceCall } from "@/features/voice/useLiveKitVoiceCall";
import { setLiveKitMicrophoneEnabled } from "@/features/voice/livekit/liveKitVoiceTransport";
import { primeCallRecording } from "@/features/voice/livekit/callRecorder";
import { abandonTrainingSession } from "@/features/training/api";
import { learnerSpokeEnough } from "@/features/training/normalizeTranscript";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";
import { Button } from "@/components/ui/button";
import {
  MicPermissionPrompt,
  MicPermissionShell,
  VoiceSessionConnecting,
} from "@/features/training/components/MicPermissionPrompt";
import { MeetStyleCallSurface } from "@/features/voice/components/MeetStyleCallSurface";

export interface ModuleAssessmentVoiceSessionProps {
  sessionId: string;
  /** Called after the server signals session end (same as training results handoff). */
  onSessionFinished: () => void;
  /** User leaves before/during call without finishing — cleanup only. */
  onAbort: () => void;
  /** Mic gate / live call — parent hides footer Continue while mic prompt is up. */
  onMicPermissionChange?: (state: "pending" | "denied" | "granted") => void;
  /** Register Leave/Back abort (hangUp + onAbort) with the lesson shell footer. */
  onRegisterAbort?: (abort: (() => void) | null) => void;
}

export function ModuleAssessmentVoiceSession({
  sessionId,
  onSessionFinished,
  onAbort,
  onMicPermissionChange,
  onRegisterAbort,
}: ModuleAssessmentVoiceSessionProps) {
  const { getToken } = useAuthStore();
  const [isMuted, setIsMuted] = useState(false);
  const [micPermission, setMicPermission] = useState<"pending" | "granted" | "denied">("pending");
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
    reset();
    sessionEndedRef.current = false;
    connectedOnceRef.current = false;
    setIsEnding(false);
    return () => {
      // Local disconnect only — hangUp on unmount ends the server session and
      // breaks Strict Mode remounts / reconnect while parent still holds sessionId.
      reset();
    };
  }, [sessionId, reset]);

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
      const interval = setInterval(() => {
        setSessionTime((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isConnected]);

  useEffect(() => {
    void setLiveKitMicrophoneEnabled(!isMuted);
  }, [isMuted, isConnected]);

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
    const localTranscript = useVoiceSessionStore.getState().transcript;
    if (!learnerSpokeEnough(localTranscript) && sessionId) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    hangUp();
    onSessionFinished();
  }, [hangUp, onSessionFinished, sessionId]);

  const handleExit = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    const neverConnected = !connectedOnceRef.current;
    hangUp();
    reset();
    if (neverConnected && sessionId) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    onAbort();
  }, [hangUp, reset, onAbort, sessionId]);

  useEffect(() => {
    if (!onRegisterAbort) return;
    onRegisterAbort(handleExit);
    return () => onRegisterAbort(null);
  }, [onRegisterAbort, handleExit]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  if (!token) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4">
        <div className="mb-6 h-16 w-16 animate-spin rounded-full border-4 border-[color:var(--blue)]/25 border-t-[color:var(--blue)]" />
        <h2 className="mb-2 text-lg font-semibold text-foreground">Signing in…</h2>
        <p className="text-sm text-muted-foreground">Preparing your assessment call</p>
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
    const phaseLabel =
      !isConnected && isConnecting
        ? "Connecting…"
        : isConnected && !isWsReady
          ? "Almost ready…"
          : "Connecting…";
    return <VoiceSessionConnecting label={phaseLabel} />;
  }

  if (connectionError) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4">
        <div className="w-full max-w-[340px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-6 text-center">
          <h1 className="text-sn-md font-semibold text-foreground">Connection failed</h1>
          <p className="mt-1.5 text-sn-sm text-muted-foreground">{connectionError}</p>
          <Button
            className="mt-5 w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
            onClick={handleExit}
          >
            Back to briefing
          </Button>
        </div>
      </div>
    );
  }

  return (
    <MeetStyleCallSurface
      personaName={personaName ?? "Prospect"}
      sessionTime={sessionTime}
      sessionCallDirection={sessionCallDirection}
      sessionTrainingCase={sessionTrainingCase}
      meetingLabel="Module assessment"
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
  );
}
