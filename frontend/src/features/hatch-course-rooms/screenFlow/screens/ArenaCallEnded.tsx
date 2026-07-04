"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle2, GraduationCap, Loader2, PhoneOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type ArenaCallEndedPhase = "wrapping" | "scoring" | "mentor";

export interface ArenaCallEndedProps {
  prospectName: string;
  prospectSubtitle?: string;
  stageLabel?: string;
  durationSeconds: number;
  phase?: ArenaCallEndedPhase;
  className?: string;
}

const PHASE_COPY: Record<ArenaCallEndedPhase, { title: string; detail: string }> = {
  wrapping: {
    title: "Saving your conversation",
    detail: "Wrapping up the transcript…",
  },
  scoring: {
    title: "Scoring your performance",
    detail: "Your mentor debrief is on the way…",
  },
  mentor: {
    title: "Connecting with your mentor",
    detail: "Almost there…",
  },
};

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ArenaCallEnded({
  prospectName,
  prospectSubtitle,
  stageLabel,
  durationSeconds,
  phase = "wrapping",
  className,
}: ArenaCallEndedProps) {
  const accent = "hsl(var(--hatch-flow-accent))";
  const accentGlow = "hsl(var(--hatch-flow-accent) / 0.22)";
  const accentBg = "hsl(var(--hatch-flow-accent) / 0.08)";
  const accentBorder = "hsl(var(--hatch-flow-accent) / 0.25)";
  const copy = PHASE_COPY[phase];
  const initial = prospectName.charAt(0).toUpperCase();

  return (
    <motion.div
      className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6", className)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 85% 60% at 50% 110%, ${accentGlow} 0%, transparent 55%),
            radial-gradient(ellipse 55% 45% at 50% 0%, ${accentBg} 0%, transparent 50%),
            hsl(var(--background))
          `,
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none opacity-[0.18]"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 50%, ${accentBorder} 1px, transparent 1px)`,
          backgroundSize: "28px 28px",
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, delay: 0.05 }}
        className="relative z-10 w-full max-w-md"
      >
        <div
          className="rounded-2xl border border-border/70 bg-card/90 p-8 shadow-2xl backdrop-blur-md"
          style={{ boxShadow: `0 24px 60px -20px ${accentGlow}` }}
        >
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
              <motion.div
                className="absolute inset-0 rounded-full border-2"
                style={{ borderColor: accentBorder }}
                animate={{
                  scale: [1, 1.08, 1],
                  opacity: [0.5, 0.85, 0.5],
                }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="absolute inset-2 rounded-full"
                style={{ background: accentBg, border: `1px solid ${accentBorder}` }}
                animate={{ scale: [1, 1.03, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
              />
              <div
                className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full text-xl font-black text-foreground"
                style={{ background: accentBg, border: `1px solid ${accentBorder}` }}
              >
                {initial}
              </div>
              <motion.div
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-success text-success-foreground shadow-md"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 22, delay: 0.2 }}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              </motion.div>
            </div>

            <p className="mb-1 text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">Call ended</p>
            <h2 className="mb-1 text-2xl font-black tracking-tight text-foreground">{prospectName}</h2>
            {prospectSubtitle && (
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{prospectSubtitle}</p>
            )}
          </div>

          <div className="mb-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/60 bg-muted/40 px-4 py-3 text-center">
              <p className="mb-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Duration</p>
              <p className="font-mono text-lg font-black tabular-nums text-foreground">{formatDuration(durationSeconds)}</p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/40 px-4 py-3 text-center">
              <p className="mb-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Stage</p>
              <p className="truncate text-sm font-bold text-foreground">{stageLabel ?? "Practice"}</p>
            </div>
          </div>

          <div
            className="flex items-start gap-3 rounded-xl border px-4 py-3.5"
            style={{ borderColor: accentBorder, background: accentBg }}
          >
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background/80">
              {phase === "mentor" ? (
                <GraduationCap className="h-4 w-4" style={{ color: accent }} aria-hidden />
              ) : phase === "scoring" ? (
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: accent }} aria-hidden />
              ) : (
                <PhoneOff className="h-4 w-4" style={{ color: accent }} aria-hidden />
              )}
            </div>
            <div className="min-w-0 text-left">
              <p className="text-sm font-bold text-foreground">{copy.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{copy.detail}</p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-hatchFlow-accent" aria-hidden />
            <span className="text-xs font-semibold text-muted-foreground">Please wait</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
