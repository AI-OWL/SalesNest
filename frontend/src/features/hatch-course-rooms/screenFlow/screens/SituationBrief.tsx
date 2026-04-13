"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { SituationBriefScreen, SituationBrief2Screen } from "../screenFlowTypes";

export interface SituationBriefProps {
  screen: SituationBriefScreen | SituationBrief2Screen;
  onComplete: () => void;
  onContinue?: () => void;
}

const fontApp = "var(--font-app)";

/** Shared immersive arena background — matches ArenaIntro/ArenaCall/ArenaMentor */
function ArenaAmbientBg() {
  return (
    <div
      aria-hidden
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse 90% 60% at 50% 110%, hsl(var(--hatch-flow-accent) / 0.06) 0%, transparent 50%),
          radial-gradient(ellipse 70% 50% at 50% -10%, hsl(var(--hatch-flow-accent) / 0.04) 0%, transparent 45%),
          hsl(var(--background))
        `,
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// VOICEMAIL BRIEFING
// ─────────────────────────────────────────────────────────────────────────────

type ScriptItem = string | { ms: number };

function wordsWithPauses(text: string): ScriptItem[] {
  const items: ScriptItem[] = [];
  const words = text.trim().split(/\s+/);
  words.forEach((w, i) => {
    items.push(w);
    if (w.endsWith(".") || w.endsWith("?") || w.endsWith("!")) {
      items.push({ ms: i === words.length - 1 ? 500 : 380 });
    } else if (w.endsWith(",") || w.endsWith("—") || w.endsWith("–")) {
      items.push({ ms: 190 });
    } else if ((i + 1) % 8 === 0) {
      items.push({ ms: 100 });
    }
  });
  return items;
}

function buildScript(firstName: string, about: string, trigger: string): ScriptItem[] {
  return [
    "Hey", { ms: 260 },
    "—", { ms: 160 },
    "so,", { ms: 300 },
    `${firstName}.`, { ms: 480 },
    "Listen,", { ms: 180 },
    ...wordsWithPauses(about),
    { ms: 580 },
    "And", { ms: 100 },
    "—", { ms: 160 },
    "heads", "up:", { ms: 240 },
    ...wordsWithPauses(trigger),
    { ms: 600 },
    "Alright.", { ms: 280 },
    "Good", "luck.", { ms: 360 },
    "You've", "got", "this.",
  ];
}

const WAVE_BARS = Array.from({ length: 54 }, (_, i) =>
  Math.round(4 + Math.abs(Math.sin(i * 0.52) * 13 + Math.sin(i * 1.27) * 7))
);

interface VoicemailBriefingProps {
  stageTitle: string;
  callerName: string;
  firstName: string;
  about: string;
  trigger: string;
  audioUrl?: string;
  onBeginSession: () => void;
}

function VoicemailBriefing({
  stageTitle,
  callerName,
  firstName,
  about,
  trigger,
  audioUrl,
  onBeginSession,
}: VoicemailBriefingProps) {
  const script = useRef<ScriptItem[]>(buildScript(firstName, about, trigger));
  const totalMs = useRef(
    script.current.reduce<number>((acc, item) =>
      typeof item === "string" ? acc + 130 : acc + item.ms, 0)
  );
  const totalWords = useRef(
    script.current.filter((i): i is string => typeof i === "string").length
  );

  const [visibleWords, setVisibleWords] = useState<string[]>([]);
  const [wordCount, setWordCount] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [done, setDone] = useState(false);
  const [showCta, setShowCta] = useState(false);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const allWords = script.current.filter((i): i is string => typeof i === "string");
    let cancelled = false;
    let localElapsed = 0;
    let localWords = 0;
    let rafId = 0;
    let ctaTimer: ReturnType<typeof setTimeout> | null = null;
    let audioEl: HTMLAudioElement | null = null;
    /** Avoid slice + setState every rAF when word index unchanged */
    let lastRevealedCount = 0;
    /** Throttle elapsed updates — UI only needs ~20fps for timer/bar */
    let lastElapsedMsCommitted = 0;
    const ELAPSED_MS_MIN_STEP = 50;

    const revealByCount = (count: number) => {
      if (count === lastRevealedCount) return;
      lastRevealedCount = count;
      setVisibleWords(allWords.slice(0, count));
      setWordCount(count);
      if (transcriptRef.current) {
        transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
      }
    };

    const markDone = () => {
      if (cancelled) return;
      const finalCount = totalWords.current;
      if (finalCount !== lastRevealedCount) {
        lastRevealedCount = finalCount;
        setVisibleWords(allWords.slice(0, finalCount));
        setWordCount(finalCount);
        if (transcriptRef.current) {
          transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
        }
      }
      const endMs = audioEl && Number.isFinite(audioEl.duration) ? audioEl.duration * 1000 : totalMs.current;
      lastElapsedMsCommitted = endMs;
      setElapsedMs(endMs);
      setDone(true);
      if (ctaTimer) clearTimeout(ctaTimer);
      ctaTimer = setTimeout(() => setShowCta(true), 450);
    };

    const runTimedFallback = async () => {
      await new Promise<void>(r => setTimeout(r, 500));
      for (const item of script.current) {
        if (cancelled) return;
        const delay = typeof item === "string" ? 130 : item.ms;
        await new Promise<void>(r => setTimeout(r, delay));
        if (cancelled) return;
        if (typeof item === "string") {
          localWords++;
          revealByCount(localWords);
        }
        localElapsed += delay;
        setElapsedMs(localElapsed);
      }
      if (!cancelled) {
        setDone(true);
        ctaTimer = setTimeout(() => setShowCta(true), 450);
      }
    };

    if (audioUrl) {
      audioEl = new Audio(audioUrl);
      const tick = () => {
        if (cancelled || !audioEl) return;
        const current = audioEl.currentTime || 0;
        const duration =
          Number.isFinite(audioEl.duration) && audioEl.duration > 0
            ? audioEl.duration
            : Math.max(totalMs.current / 1000, 0.001);
        const ratio = Math.max(0, Math.min(1, current / duration));
        const ms = current * 1000;
        if (Math.abs(ms - lastElapsedMsCommitted) >= ELAPSED_MS_MIN_STEP) {
          lastElapsedMsCommitted = ms;
          setElapsedMs(ms);
        }
        revealByCount(Math.floor(ratio * totalWords.current));
        if (!audioEl.paused && !audioEl.ended) {
          rafId = requestAnimationFrame(tick);
        }
      };

      const onEnded = () => {
        markDone();
      };

      audioEl.addEventListener("ended", onEnded);
      audioEl.play().then(() => {
        rafId = requestAnimationFrame(tick);
      }).catch(() => {
        void runTimedFallback();
      });

      return () => {
        cancelled = true;
        if (ctaTimer) clearTimeout(ctaTimer);
        if (rafId) cancelAnimationFrame(rafId);
        audioEl?.pause();
        audioEl?.removeEventListener("ended", onEnded);
        audioEl = null;
      };
    } else {
      void runTimedFallback();
      return () => {
        cancelled = true;
        if (ctaTimer) clearTimeout(ctaTimer);
        if (rafId) cancelAnimationFrame(rafId);
      }
    }
  }, [audioUrl]);

  const progressPct = Math.min((elapsedMs / totalMs.current) * 100, 100);
  const playedBars = Math.floor((wordCount / Math.max(totalWords.current, 1)) * WAVE_BARS.length);
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(totalMs.current / 1000);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex flex-col flex-1 min-h-0 w-full overflow-hidden"
      style={{ fontFamily: fontApp }}
    >
      <ArenaAmbientBg />
      <div className="relative z-10 flex flex-col flex-1 min-h-0 px-4 sm:px-6 pt-8 pb-8 overflow-hidden gap-5 max-w-xl mx-auto w-full">
      {/* Caller row — floating pill */}
      <div className="flex items-center gap-3 flex-shrink-0 px-4 py-3 rounded-2xl bg-card/60 backdrop-blur-md border border-border/60 shadow-sm">
        <div className="relative w-10 h-10 rounded-full bg-muted/80 border border-border/60 flex items-center justify-center text-xl flex-shrink-0">
          🧑‍💼
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-success border-2 border-background" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-bold text-foreground leading-none mb-0.5">{callerName}</div>
          <div className="text-[11px] text-muted-foreground">Left a voicemail</div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-destructive/10 border border-destructive/25 flex-shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
          <span className="text-[9px] font-black text-destructive tracking-widest uppercase">New</span>
        </div>
      </div>

      {/* Player bar — glass */}
      <div className="rounded-2xl bg-card/50 backdrop-blur-md border border-border/50 p-4 flex flex-col gap-3 flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-hatchFlow-accent flex items-center justify-center flex-shrink-0 shadow-[0_0_14px_hsl(var(--hatch-flow-accent)/0.35)]">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" className="text-hatchFlow-foreground ml-0.5">
              <path d="M2 1.5l9 4.5-9 4.5V1.5z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-semibold text-foreground truncate leading-none mb-0.5">
              Before your call with {firstName}
            </div>
            <div className="text-[10px] text-muted-foreground">{stageTitle} · {callerName}</div>
          </div>
          <div className="font-mono text-[11px] text-muted-foreground flex-shrink-0">
            {fmt(elapsedSec)} / {fmt(totalSec)}
          </div>
        </div>

        <div className="flex items-center gap-[2px] h-7">
          {WAVE_BARS.map((h, i) => (
            <div
              key={i}
              className={cn(
                "flex-shrink-0 w-[3px] rounded-full transition-colors duration-100",
                i < playedBars ? "bg-hatchFlow-accent" : "bg-muted-foreground/20"
              )}
              style={{ height: `${h}px` }}
            />
          ))}
        </div>

        <div className="h-[2px] rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-hatchFlow-accent rounded-full shadow-[0_0_6px_hsl(var(--hatch-flow-accent)/0.5)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Transcript — glass */}
      <div className="flex-1 rounded-2xl bg-card/40 backdrop-blur-sm border border-border/50 p-4 flex flex-col min-h-0 overflow-hidden shadow-sm">
        <div className="flex items-center justify-between mb-3 flex-shrink-0">
          <span className="text-[9px] font-black tracking-[0.25em] uppercase text-muted-foreground">
            Transcript
          </span>
          <AnimatePresence>
            {!done && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-hatchFlow-accent animate-pulse" />
                <span className="text-[9px] font-bold text-hatchFlow-accent tracking-widest uppercase">
                  Transcribing
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div ref={transcriptRef} className="flex-1 overflow-y-auto">
          <p className="font-mono text-[13px] leading-[1.85] text-foreground/80">
            {visibleWords.map((word, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.1 }}
              >
                {word}{" "}
              </motion.span>
            ))}
            {!done && (
              <span
                className="inline-block w-[2px] h-[14px] bg-hatchFlow-accent align-middle ml-px"
                style={{ animation: "vmCursorBlink 0.85s step-end infinite" }}
              />
            )}
          </p>
        </div>
      </div>

      <AnimatePresence>
        {showCta && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ease: "easeOut", duration: 0.4 }}
            onClick={onBeginSession}
            className="w-full py-4 rounded-2xl bg-success text-success-foreground font-black tracking-[0.2em] uppercase text-[11px] shadow-[0_12px_35px_hsl(var(--success)/0.3)] hover:opacity-95 active:scale-[0.99] transition-all flex-shrink-0 border-0"
          >
            Begin Session
          </motion.button>
        )}
      </AnimatePresence>
      </div>

      <style jsx global>{`
        @keyframes vmCursorBlink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0; }
        }
      `}</style>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN: all data from screen passed by ScreenContent (screen.payload)
// ─────────────────────────────────────────────────────────────────────────────

export function SituationBrief({ screen, onComplete, onContinue }: SituationBriefProps) {
  const payload = screen?.payload;
  const stageTitle = payload?.stageTitle ?? "Briefing";
  const profile = payload?.profile;

  const firstName = profile?.name?.split(" ")[0] ?? "Prospect";
  const callerName = profile?.name ?? "Prospect";
  const about = profile?.about ?? "";
  const trigger = profile?.post2 ?? "";
  const payloadWithAudio = payload as { audio_url?: unknown };
  const audioUrl =
    typeof payloadWithAudio.audio_url === "string" ? payloadWithAudio.audio_url : undefined;

  if (!payload || !profile) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-muted-foreground" style={{ fontFamily: fontApp }}>
        No briefing data.
      </div>
    );
  }

  return (
    <VoicemailBriefing
      stageTitle={stageTitle}
      callerName={callerName}
      firstName={firstName}
      about={about}
      trigger={trigger}
      audioUrl={audioUrl}
      onBeginSession={() => (onContinue ?? onComplete)()}
    />
  );
}
