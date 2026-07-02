"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, MicOff, PhoneOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ArenaCallScreen } from "../screenFlowTypes";
import { ArenaCallEnded, type ArenaCallEndedPhase } from "./ArenaCallEnded";
import { useAuthStore } from "@/store/authStore";
import { useVoiceSessionStore } from "@/store/voiceSessionStore";
import { useAudioRecorder } from "@/lib/audio/useAudioRecorder";
import { useAudioPlayback } from "@/lib/audio/useAudioPlayback";
import { createTrainingSession } from "@/features/training/api";
import type { CreateTrainingSessionInput } from "@/types";

export interface ArenaCallLiveProps {
  screen: ArenaCallScreen;
  /** True while parent submits call results to the API */
  submitting?: boolean;
  onComplete: (data: {
    repTranscript: { speaker: string; text: string; timestamp?: string }[];
    botTranscript: { speaker: string; text: string; timestamp?: string }[];
    durationSeconds: number;
  }) => void;
}

const STAGE_CONFIG: Record<number, { accentVar: string; label: string }> = {
  0: { accentVar: "var(--hatch-flow-accent)", label: "OPENING" },
  1: { accentVar: "var(--hatch-flow-highlight)", label: "DISCOVERY" },
  2: { accentVar: "var(--warning)", label: "OBJECTIONS" },
  3: { accentVar: "var(--success)", label: "CLOSING" },
};

function hslVar(cssVar: string) {
  return `hsl(${cssVar})`;
}

function SoundRing({ speaking, colorVar }: { speaking: boolean; colorVar: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute rounded-full border-2"
          style={{
            borderColor: speaking ? `hsl(${colorVar} / ${0.4 - i * 0.1})` : "transparent",
            width: 110 + i * 35,
            height: 110 + i * 35,
          }}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={
            speaking
              ? {
                  scale: [0.8, 1.25, 1],
                  opacity: [0.3, 0.1, 0.25],
                  transition: { duration: 1.5, repeat: Infinity, delay: i * 0.3 },
                }
              : { scale: 0.8, opacity: 0 }
          }
        />
      ))}
    </div>
  );
}

function Waveform({ speaking, colorVar, bars = 24 }: { speaking: boolean; colorVar: string; bars?: number }) {
  const [heights, setHeights] = useState<number[]>(Array(bars).fill(4));

  useEffect(() => {
    if (!speaking) {
      setHeights(Array(bars).fill(4));
      return;
    }
    const iv = setInterval(() => {
      setHeights(
        Array(bars)
          .fill(0)
          .map((_, i) => {
            const center = bars / 2;
            const envelope = 1 - (Math.abs(i - center) / center) * 0.5;
            return Math.max(4, Math.round((0.3 + Math.random() * 0.7) * 45 * envelope));
          }),
      );
    }, 100);
    return () => clearInterval(iv);
  }, [speaking, bars]);

  return (
    <div className="flex items-center justify-center gap-1 h-12">
      {heights.map((h, i) => (
        <motion.div
          key={i}
          className="w-1.5 rounded-full"
          style={{
            height: speaking ? h : 4,
            background: speaking ? hslVar(colorVar) : "hsl(var(--muted-foreground) / 0.2)",
          }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
        />
      ))}
    </div>
  );
}

const DEFAULT_TIME_LIMIT_SECONDS = 60;

const SESSION_WRAP_TIMEOUT_MS = 8000;

export function ArenaCallLive({ screen, submitting = false, onComplete }: ArenaCallLiveProps) {
  const { stageTitle, prospectName, prospectSubtitle, timeLimitSeconds = DEFAULT_TIME_LIMIT_SECONDS } = screen.payload;
  const stageIndex = ["opening", "discovery", "objections", "closing"].findIndex((s) =>
    stageTitle?.toLowerCase().includes(s),
  );
  const stage = STAGE_CONFIG[Math.max(0, stageIndex)];
  const name = prospectName ?? "Prospect";
  const subtitle = prospectSubtitle ?? "";

  const [elapsed, setElapsed] = useState(0);
  const [prospectSpeaking, setProspectSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [starting, setStarting] = useState(false);
  /** True once user clicks "Start call" — timer runs from then. */
  const [timerStarted, setTimerStarted] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRef = useRef(false);

  const { getToken, user } = useAuthStore();
  const {
    isConnected,
    isConnecting,
    connectionError,
    transcript,
    sessionSummary,
    connect,
    sendAudio,
    endSession,
    disconnect,
  } = useVoiceSessionStore();

  const { startRecording, stopRecording, isRecording } = useAudioRecorder({
    onAudioData: (base64) => {
      if (isConnected && !callEnded) {
        sendAudio(base64);
        setUserSpeaking(true);
      }
    },
  });

  const { queueAudio, clearQueue } = useAudioPlayback();

  // Handle AI audio events
  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ data: string }>;
      if (customEvent.detail?.data) {
        queueAudio(customEvent.detail.data);
        setProspectSpeaking(true);
        setTimeout(() => setProspectSpeaking(false), 500);
      }
    };
    window.addEventListener("ai-audio", handler);
    return () => window.removeEventListener("ai-audio", handler);
  }, [queueAudio]);

  const remaining = Math.max(0, timeLimitSeconds - elapsed);

  // Countdown: runs from when user clicks "Start call"; at 0:00 auto-end call
  useEffect(() => {
    if (!timerStarted || callEnded) return;
    timerRef.current = setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        if (next >= timeLimitSeconds) return timeLimitSeconds;
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [timerStarted, callEnded, timeLimitSeconds]);

  // Start voice session when user clicks start; timer starts here
  const handleStartCall = useCallback(async () => {
    if (starting || isConnected) return;
    setTimerStarted(true);
    setStarting(true);
    try {
      const token = await getToken();
      if (!token || !user?.id) {
        console.error("No auth token or user id for arena call");
        return;
      }
      const payload: CreateTrainingSessionInput = {
        user_id: user.id,
        session_type: "voice",
      };
      const session = await createTrainingSession(payload, { token });
      if (session?.id) {
        connect(session.id, token);
      }
    } catch (e) {
      console.error("Failed to start arena training session", e);
    } finally {
      setStarting(false);
    }
  }, [starting, isConnected, getToken, user, connect]);

  // End call and finalize transcript
  const handleEndCall = useCallback(() => {
    setCallEnded(true);
    stopRecording();
    clearQueue();
    endSession();
  }, [stopRecording, clearQueue, endSession]);

  // Auto-end when countdown reaches 0
  useEffect(() => {
    if (remaining === 0 && timerStarted && !callEnded) {
      handleEndCall();
    }
  }, [remaining, timerStarted, callEnded, handleEndCall]);

  // Start recording only after WebSocket is connected
  useEffect(() => {
    if (isConnected && !isRecording && !callEnded) {
      startRecording();
    }
  }, [isConnected, isRecording, callEnded, startRecording]);

  const finalizeCall = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;

    stopRecording();
    clearQueue();
    disconnect();

    const repTranscript = transcript
      .filter((t) => t.role === "user")
      .map((t) => ({ speaker: "rep", text: t.content, timestamp: t.timestamp }));
    const botTranscript = transcript
      .filter((t) => t.role === "assistant")
      .map((t) => ({ speaker: "prospect", text: t.content, timestamp: t.timestamp }));

    onComplete({
      repTranscript,
      botTranscript,
      durationSeconds: elapsed,
    });
  }, [transcript, elapsed, onComplete, stopRecording, clearQueue, disconnect]);

  // When backend signals session end, notify parent
  useEffect(() => {
    if (!callEnded || !sessionSummary) return;
    finalizeCall();
  }, [callEnded, sessionSummary, finalizeCall]);

  // Fallback if session summary is slow or missing
  useEffect(() => {
    if (!callEnded || sessionSummary) return;
    const timeout = setTimeout(finalizeCall, SESSION_WRAP_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [callEnded, sessionSummary, finalizeCall]);

  const endedPhase: ArenaCallEndedPhase = submitting ? "scoring" : sessionSummary ? "scoring" : "wrapping";

  const stageAccentVar = stage.accentVar;
  const m = String(Math.floor(remaining / 60)).padStart(2, "0");
  const s = String(remaining % 60).padStart(2, "0");

  return (
    <motion.div
      className="relative flex flex-col min-h-[85vh] w-full overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {/* Immersive ambient background — matches brief/mentor */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 90% 70% at 50% 100%, hsl(var(--hatch-flow-accent) / 0.05) 0%, transparent 55%),
            radial-gradient(ellipse 60% 50% at 50% 20%, hsl(var(--hatch-flow-accent) / 0.03) 0%, transparent 45%),
            hsl(var(--background))
          `,
        }}
      />
      <AnimatePresence>
        {callEnded && (
          <ArenaCallEnded
            prospectName={name}
            prospectSubtitle={subtitle || undefined}
            stageLabel={stageTitle}
            durationSeconds={elapsed}
            phase={endedPhase}
          />
        )}
      </AnimatePresence>

      {/* ── CENTRAL HUB ── */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-4 relative z-10">
        {/* Visualizer Orb */}
        <div className="relative w-48 h-48 flex items-center justify-center mb-10">
          <SoundRing speaking={prospectSpeaking} colorVar={stageAccentVar} />

          <motion.div
            className="relative z-10 w-32 h-32 rounded-full flex items-center justify-center text-4xl font-black text-foreground bg-card border border-border/80 shadow-xl"
            animate={prospectSpeaking ? { scale: [1, 1.05, 1] } : {}}
            transition={{ duration: 0.5, repeat: Infinity }}
          >
            {name.charAt(0).toUpperCase()}
          </motion.div>
        </div>

        {/* Prospect Meta */}
        <div className="text-center space-y-1 mb-8">
          <h2 className="text-2xl font-black tracking-tight text-foreground">{name}</h2>
          {subtitle && (
            <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">{subtitle}</p>
          )}
          <div className="pt-4">
            <Waveform speaking={prospectSpeaking} colorVar={stageAccentVar} bars={32} />
          </div>
          <p
            className={cn(
              "text-[10px] font-black tracking-[0.2em] uppercase pt-4 transition-colors",
              prospectSpeaking ? "text-hatchFlow-accent" : "text-muted-foreground",
            )}
          >
            {prospectSpeaking ? `${name} is speaking...` : "Signal Active"}
          </p>
        </div>
      </div>

      {/* ── USER HUB ── */}
      <div className="relative z-10 pb-12 pt-8 px-8">
        <div className="flex flex-col items-center space-y-6">
          <div className="w-full max-w-[140px]">
            <Waveform speaking={isRecording && !callEnded} colorVar="var(--hatch-flow-highlight)" bars={20} />
          </div>

          <div className="flex items-center justify-between w-full max-w-[320px]">
            <div className="flex flex-col items-center gap-2">
              <button
                className="w-14 h-14 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors"
                onClick={() => {
                  if (isRecording) {
                    stopRecording();
                  } else if (isConnected && !callEnded) {
                    startRecording();
                  }
                }}
                disabled={!isConnected || callEnded}
              >
                {isRecording ? <MicOff className="w-5 h-5 text-destructive" /> : <Mic className="w-5 h-5" />}
              </button>
              <span className="text-[9px] font-black tracking-widest text-muted-foreground uppercase">
                {isRecording ? "Mute" : "Unmute"}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xl font-black tabular-nums tracking-tighter text-foreground">
                {m}:{s}
              </span>
              <span className="text-[9px] font-black tracking-widest text-success uppercase">
                {isConnected ? "Live Session" : timerStarted && (isConnecting || starting) ? "Connecting..." : "Ready"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={callEnded ? undefined : handleEndCall}
                className="w-16 h-16 rounded-full bg-destructive flex items-center justify-center text-destructive-foreground shadow-[0_0_20px_hsl(var(--destructive)/0.3)] disabled:opacity-50"
                disabled={!isConnected || callEnded}
              >
                <PhoneOff className="w-7 h-7" />
              </motion.button>
              <span className="text-[9px] font-black tracking-widest text-destructive uppercase">Exit</span>
            </div>
          </div>

          {!isConnected && !callEnded && (
            <button
              onClick={handleStartCall}
              disabled={starting}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-hatchFlow-accent text-hatchFlow-foreground text-xs font-semibold hover:bg-hatchFlow-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {starting ? "Starting call..." : "Start call"}
            </button>
          )}

          {connectionError && (
            <p className="mt-2 text-xs text-destructive text-center max-w-sm">{connectionError}</p>
          )}
        </div>
      </div>
    </motion.div>
  );
}

