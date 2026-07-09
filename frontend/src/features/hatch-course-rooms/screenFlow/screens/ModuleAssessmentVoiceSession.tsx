"use client";

/**
 * In-module voice surface for Hatch module_assessment — same WS/audio stack as /training/[sessionId]
 * but rendered inside the course room overlay (no route change to Training Hub).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAudioPlayback, useAudioRecorder } from "@/lib/audio";
import { useAuthStore } from "@/store/authStore";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { MicPermissionPrompt, MicPermissionShell, VoiceSessionConnecting } from "@/features/training/components/MicPermissionPrompt";
import {
  PracticePersonaCard,
  resolvePracticeCallStatus,
} from "@/features/training/components/PracticePersonaCard";
import { cn } from "@/lib/utils";

export interface ModuleAssessmentVoiceSessionProps {
  sessionId: string;
  /** Called after the server signals session end (same as training results handoff). */
  onSessionFinished: () => void;
  /** User leaves before/during call without finishing — cleanup only. */
  onAbort: () => void;
}

export function ModuleAssessmentVoiceSession({
  sessionId,
  onSessionFinished,
  onAbort,
}: ModuleAssessmentVoiceSessionProps) {
  const { getToken } = useAuthStore();
  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    userSpeechActive,
    personaName,
    sessionSummary,
    frustrationLevel,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    connect,
    disconnect,
    sendAudio,
    sendInterrupt,
    endSession,
    reset,
  } = useVoiceSessionStore();

  const [isMuted, setIsMuted] = useState(false);
  const [micPermission, setMicPermission] = useState<"pending" | "granted" | "denied">("pending");
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const sessionEndedRef = useRef(false);
  const bargeInCooldownRef = useRef(0);
  const playbackBargeInGuardUntilRef = useRef(0);
  const isMutedRef = useRef(isMuted);
  const isConnectedRef = useRef(isConnected);
  const isWsReadyRef = useRef(isWsReady);
  const isAISpeakingRef = useRef(isAISpeaking);
  isMutedRef.current = isMuted;
  isConnectedRef.current = isConnected;
  isWsReadyRef.current = isWsReady;
  isAISpeakingRef.current = isAISpeaking;

  useEffect(() => {
    reset();
    sessionEndedRef.current = false;
    return () => {
      reset();
    };
  }, [sessionId, reset]);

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

  const {
    queueAudio,
    clearQueue,
    playbackBusyRef,
    isPlaying: isLocalPlaybackActive,
    resumeAudioFromUserGesture,
  } = useAudioPlayback({
    onPlaybackStart: () => {
      playbackBargeInGuardUntilRef.current = Date.now() + 1300;
    },
    onPlaybackEnd: () => {},
  });

  const {
    startRecording,
    stopRecording,
    isRecording,
    setInputEnabled,
  } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.048,
    onAudioData: (base64Audio) => {
      if (isMutedRef.current) return;
      if (isConnectedRef.current && isWsReadyRef.current) {
        sendAudio(base64Audio);
      }
    },
    onSpeechStart: (maxAmplitude) => {
      if (isMutedRef.current) return;
      if (Date.now() < playbackBargeInGuardUntilRef.current) return;
      if (!isAISpeakingRef.current && !playbackBusyRef.current) return;
      if (playbackBusyRef.current && maxAmplitude < 0.082) return;
      const now = Date.now();
      if (now < bargeInCooldownRef.current) return;
      bargeInCooldownRef.current = now + 900;
      sendInterrupt();
      clearQueue();
    },
    onError: (error) => {
      console.error("Recording error:", error);
    },
  });

  useEffect(() => {
    if (!isRecording) return;
    setInputEnabled(!isMuted);
  }, [isMuted, isRecording, setInputEnabled]);

  const handleAllowMicrophoneAndJoin = useCallback(async () => {
    try {
      await resumeAudioFromUserGesture();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission("granted");
    } catch {
      setMicPermission("denied");
    }
  }, [resumeAudioFromUserGesture]);

  useEffect(() => {
    if (!token || !sessionId || micPermission !== "granted") {
      return;
    }
    connect(sessionId, token);
    return () => {
      disconnect();
    };
  }, [token, sessionId, micPermission, connect, disconnect]);

  useEffect(() => {
    if (isConnected && isWsReady && !isRecording) {
      startRecording();
    }
  }, [isConnected, isWsReady, isRecording, startRecording]);

  useEffect(() => {
    const handleAIAudio = (event: Event) => {
      const { data } = (event as CustomEvent<{ data: string }>).detail;
      queueAudio(data);
    };
    window.addEventListener("ai-audio", handleAIAudio as EventListener);
    return () => {
      window.removeEventListener("ai-audio", handleAIAudio as EventListener);
    };
  }, [queueAudio]);

  useEffect(() => {
    const handleInterrupt = () => {
      clearQueue();
    };
    window.addEventListener("ai-interrupt", handleInterrupt as EventListener);
    return () => {
      window.removeEventListener("ai-interrupt", handleInterrupt as EventListener);
    };
  }, [clearQueue]);

  useEffect(() => {
    if (
      !sessionSummary ||
      typeof sessionSummary !== "object" ||
      Object.keys(sessionSummary).length === 0
    ) {
      return;
    }
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    stopRecording();
    clearQueue();
    disconnect();
    onSessionFinished();
  }, [sessionSummary, stopRecording, clearQueue, disconnect, onSessionFinished]);

  const handleEndSession = useCallback(() => {
    stopRecording();
    clearQueue();
    endSession();
  }, [stopRecording, clearQueue, endSession]);

  const handleExit = useCallback(() => {
    stopRecording();
    clearQueue();
    disconnect();
    reset();
    onAbort();
  }, [stopRecording, clearQueue, disconnect, reset, onAbort]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (!token) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4">
        <div className="mb-6 h-20 w-20 animate-spin rounded-full border-4 border-[color:var(--blue)]/30 border-t-[color:var(--blue)]" />
        <h2 className="mb-2 text-xl font-bold text-foreground">Signing in…</h2>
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
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-[color:var(--s2)] px-4">
        <div className="w-full max-w-[340px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-6 text-center">
          <h1 className="text-[17px] font-semibold text-foreground">Connection failed</h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">{connectionError}</p>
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
    <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--s2)] font-sans antialiased not-italic">
      <header className="flex items-center justify-between gap-2 border-b border-[color:var(--line2)] bg-[color:var(--s1)] p-3 sm:p-4">
        <Button variant="ghost" size="sm" onClick={handleExit} className="gap-2 shrink-0">
          <ArrowLeft className="h-4 w-4" />
          Exit
        </Button>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {sessionCallDirection && (
            <Badge
              variant="secondary"
              className="border border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] font-medium capitalize text-[color:var(--t1)] sm:text-xs"
            >
              {sessionCallDirection === "inbound" ? "Inbound" : "Outbound"} · practice
            </Badge>
          )}
          {sessionTrainingCase && (
            <Badge
              variant="outline"
              className="hidden border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] text-[color:var(--t2)] sm:inline-flex sm:text-xs"
            >
              {sessionTrainingCase === "worst_case"
                ? "Worst case"
                : sessionTrainingCase === "best_case"
                  ? "Best case"
                  : "Typical drill"}
            </Badge>
          )}
          <Badge
            variant="outline"
            className="border-[color:var(--line2)] bg-[color:var(--s2)] font-mono text-xs tabular-nums text-[color:var(--t2)]"
          >
            {formatTime(sessionTime)}
          </Badge>
          <Badge variant={isRecording ? "destructive" : "secondary"} className="gap-1.5 text-xs">
            {isRecording && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
            {isRecording ? "Live" : "Ready"}
          </Badge>
        </div>
        <Button variant="destructive" size="sm" onClick={handleEndSession} className="shrink-0 gap-2">
          <Phone className="h-4 w-4" />
          <span className="hidden sm:inline">End call</span>
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-24 pt-4 sm:pb-28">
        <div className="flex w-full max-w-[360px] flex-col items-center gap-4">
          <PracticePersonaCard
            variant="live"
            name={personaName ?? "Prospect"}
            status={resolvePracticeCallStatus({
              userSpeechActive,
              isAIThinking,
              isAISpeaking,
              isLocalPlaybackActive,
            })}
            frustrationLevel={frustrationLevel}
            active={isAISpeaking || isLocalPlaybackActive}
            thinking={isAIThinking && !isAISpeaking && !isLocalPlaybackActive}
          />

          {frustrationCallLost ? (
            <div
              className="flex w-full items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 animate-in fade-in duration-300"
              role="alert"
            >
              <PhoneOff className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
              <p className="m-0 text-[13px] leading-snug text-muted-foreground">
                The prospect ended the call. Your report will include what triggered it.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex justify-center gap-4 border-t border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <Button
          variant={isMuted ? "destructive" : "default"}
          size="icon-lg"
          onClick={toggleMute}
          className={cn(
            "rounded-full shadow-elevated",
            !isMuted && "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]",
          )}
        >
          {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </Button>
      </div>
    </div>
  );
}
