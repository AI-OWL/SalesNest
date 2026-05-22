"use client";

/**
 * In-module voice surface for Hatch module_assessment — same WS/audio stack as /training/[sessionId]
 * but rendered inside the course room overlay (no route change to Training Hub).
 */

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAudioPlayback, useAudioRecorder } from "@/lib/audio";
import { useAuthStore } from "@/store/authStore";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Headphones, Mic, MicOff, Phone, PhoneOff, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const FrustrationMeter = dynamic(
  () => import("@/components/session/FrustrationMeter").then((m) => m.FrustrationMeter),
  { ssr: false, loading: () => <div className="h-[88px] w-full max-w-lg rounded-xl bg-muted/25" /> },
);
const LiveEmotionPanel = dynamic(
  () => import("@/components/session/LiveEmotionPanel").then((m) => m.LiveEmotionPanel),
  { ssr: false, loading: () => <div className="h-[120px] w-full max-w-lg rounded-xl bg-muted/25" /> },
);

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
    frustrationScore,
    frustrationDirection,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    liveUserEmotion,
    livePersonaEmotion,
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
  } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.048,
    onAudioData: (base64Audio) => {
      if (!isMuted && isConnected && isWsReady) {
        sendAudio(base64Audio);
      }
    },
    onSpeechStart: (maxAmplitude) => {
      if (isMuted) return;
      if (Date.now() < playbackBargeInGuardUntilRef.current) return;
      if (!isAISpeaking && !playbackBusyRef.current) return;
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

  const getInitials = (name: string | null) => {
    if (!name) return "H";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase();
  };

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
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-[color:var(--s2)] px-4 py-8">
        <Card className="w-full max-w-md border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="space-y-4 pb-6 pt-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color:var(--blue)]/12">
              <Mic className="h-8 w-8 text-[color:var(--blue)]" aria-hidden />
            </div>
            <h2 className="text-center text-xl font-semibold text-foreground">Microphone for this call</h2>
            <p className="text-center text-sm leading-relaxed text-muted-foreground">
              SalesNest needs access to your microphone so the practice prospect can hear you. Your browser will ask
              for permission next — and we unlock speaker audio in the same step so the voice bot can greet you.
            </p>
            <Button
              className="w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
              size="lg"
              onClick={handleAllowMicrophoneAndJoin}
            >
              Allow microphone &amp; join call
            </Button>
            <p className="flex items-start justify-center gap-2 text-center text-xs text-muted-foreground">
              <Headphones className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Headphones optional; moderate volume works best with echo cancellation.
            </p>
            <Button type="button" variant="ghost" className="w-full" onClick={handleExit}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to briefing
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (micPermission === "denied") {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-[color:var(--s2)] px-4">
        <Card className="w-full max-w-md border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="space-y-4 pb-6 pt-8 text-center">
            <MicOff className="mx-auto h-12 w-12 text-destructive" aria-hidden />
            <h2 className="text-xl font-semibold text-foreground">Microphone blocked</h2>
            <p className="text-sm text-muted-foreground">
              Allow the microphone for this site in your browser settings, then try again.
            </p>
            <Button
              className="bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
              onClick={() => setMicPermission("pending")}
            >
              Try again
            </Button>
            <Button variant="ghost" onClick={handleExit}>
              Back to briefing
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!connectionError && (!isConnected || !isWsReady)) {
    const phaseLabel =
      !isConnected && isConnecting
        ? "Connecting…"
        : isConnected && !isWsReady
          ? "Almost ready…"
          : "Connecting…";
    const phaseDetail =
      !isConnected && isConnecting
        ? "Opening a secure voice link to your practice prospect."
        : isConnected && !isWsReady
          ? "The voice agent is loading your scenario. You will join the call in a moment."
          : "Please wait…";
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-[color:var(--s2)] px-4">
        <div className="relative mb-6">
          <div className="h-20 w-20 animate-spin rounded-full border-4 border-[color:var(--blue)]/30 border-t-[color:var(--blue)]" />
          <Phone className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-pulse text-[color:var(--blue)]" aria-hidden />
        </div>
        <h2 className="mb-2 text-xl font-bold text-foreground">{phaseLabel}</h2>
        <p className="mb-4 max-w-sm text-center text-sm text-muted-foreground">{phaseDetail}</p>
        <Button type="button" variant="ghost" size="sm" onClick={handleExit} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to briefing
        </Button>
      </div>
    );
  }

  if (connectionError) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-[color:var(--s2)] px-4">
        <Card className="w-full max-w-md border-[color:var(--line2)] bg-[color:var(--s1)] text-center">
          <CardContent className="pb-6 pt-8">
            <h1 className="mb-2 text-xl font-bold text-foreground">Connection failed</h1>
            <p className="mb-6 text-sm text-muted-foreground">{connectionError}</p>
            <Button className="bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]" onClick={handleExit}>
              Back to briefing
            </Button>
          </CardContent>
        </Card>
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

      <div className="flex min-h-0 flex-1 flex-col items-center justify-start gap-6 overflow-y-auto px-3 pb-24 pt-6 sm:gap-8 sm:px-4 sm:pb-28 sm:pt-8 lg:justify-center">
        <div className="flex w-full max-w-lg flex-col gap-2">
          <LiveEmotionPanel
            userEmotion={liveUserEmotion}
            personaEmotion={livePersonaEmotion}
            personaName={personaName ?? "Prospect"}
          />
          <FrustrationMeter
            level={frustrationLevel}
            score={frustrationScore}
            direction={frustrationDirection}
            personaName={personaName ?? "Prospect"}
          />
        </div>
        {frustrationCallLost && (
          <div
            className="flex w-full max-w-lg animate-in items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 duration-300 fade-in"
            role="alert"
          >
            <PhoneOff className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
            <div>
              <p className="m-0 text-sm font-medium text-foreground">The prospect ended the call</p>
              <p className="m-0 mt-1 text-xs leading-snug text-muted-foreground">
                Their frustration reached a breaking point. Your report will include what triggered it.
              </p>
            </div>
          </div>
        )}
        <div className="relative">
          {(isAISpeaking || isLocalPlaybackActive) && (
            <>
              <div className="absolute -inset-4 animate-ping rounded-full bg-gradient-primary opacity-20" />
              <div className="absolute -inset-2 animate-pulse rounded-full bg-gradient-primary opacity-30" />
            </>
          )}
          {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
            <div className="absolute -inset-2">
              <div className="h-full w-full animate-spin rounded-full border-4 border-[color:var(--blue)]/40 border-t-[color:var(--blue)]" />
            </div>
          )}
          <Avatar
            className={cn(
              "h-36 w-36 border-4 shadow-elevated transition-all duration-300 md:h-44 md:w-44",
              isAISpeaking || isLocalPlaybackActive
                ? "border-[color:var(--blue)] shadow-[0_0_30px_-8px_color-mix(in_srgb,var(--blue)_60%,transparent)]"
                : "border-[color:var(--line2)]",
            )}
          >
            <AvatarFallback className="bg-gradient-primary text-3xl font-bold text-white md:text-4xl">
              {getInitials(personaName)}
            </AvatarFallback>
          </Avatar>
        </div>
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-bold text-foreground md:text-3xl">
            {personaName || "Hatch Sales Persona"}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {userSpeechActive && !isAISpeaking && !isLocalPlaybackActive && !isAIThinking && (
              <div className="flex items-center gap-2 text-[color:var(--blue)]">
                <Mic className="h-4 w-4 shrink-0" aria-hidden />
                <span className="text-sm font-medium">I&apos;m with you — take your time.</span>
              </div>
            )}
            {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
              <div className="flex items-center gap-2 text-[color:var(--blue)]">
                <span className="text-sm font-medium">Thinking…</span>
              </div>
            )}
            {(isAISpeaking || isLocalPlaybackActive) && (
              <div className="flex items-center gap-2 text-[color:var(--blue)]">
                <span className="text-sm font-medium">Speaking…</span>
              </div>
            )}
            {!userSpeechActive && !isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mic className="h-4 w-4" />
                <span className="text-sm font-medium">Listening to you…</span>
              </div>
            )}
          </div>
        </div>
        <p className="flex max-w-md flex-wrap items-center justify-center gap-2 text-center text-xs text-muted-foreground sm:text-sm">
          <Headphones className="h-4 w-4 shrink-0" />
          Headphones are optional — keep speaker volume moderate so echo cancellation can separate your voice from
          Hatch.
        </p>
        <Card className="w-full max-w-md shrink-0 border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12">
                <Sparkles className="h-4 w-4 text-[color:var(--blue)]" />
              </div>
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">Pro tip:</span> Speak naturally like you&apos;re on a
                real sales call. Hatch will respond and challenge you like a real prospect.
              </p>
            </div>
          </CardContent>
        </Card>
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
