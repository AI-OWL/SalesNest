"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Sparkles } from "lucide-react";
import type { CompleteScreen as CompleteScreenType } from "../screenFlowTypes";
import {
  PRACTICE_PASS_PERCENT,
  practiceMeetsMinimum,
  sessionAccuracyPercent,
  useTutorSessionXpStore,
} from "../tutorShell/tutorSessionXp";
import { cn } from "@/lib/utils";

export interface CompleteScreenProps {
  screen: CompleteScreenType;
  onContinue?: () => void;
  /** Admin editor: same visual, no interactive continue. */
  preview?: boolean;
}

const CONFETTI_COLORS = [
  "hsl(var(--success))",
  "color-mix(in oklab, hsl(var(--success)) 70%, white)",
  "hsl(var(--blue))",
  "color-mix(in oklab, hsl(var(--blue)) 55%, white)",
  "hsl(48 96% 58%)",
  "hsl(var(--t1))",
];

type Particle = {
  id: number;
  x: number;
  y: number;
  rotate: number;
  delay: number;
  duration: number;
  size: number;
  color: string;
  kind: "rect" | "dot" | "ribbon";
};

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const onChange = () => setReduce(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduce;
}

function ConfettiBurst({ active }: { active: boolean }) {
  const reduceMotion = usePrefersReducedMotion();
  const particles = useMemo<Particle[]>(() => {
    if (!active || reduceMotion) return [];
    return Array.from({ length: 42 }, (_, i) => {
      const angle = (i / 42) * Math.PI * 2 + (i % 5) * 0.12;
      const dist = 110 + (i % 7) * 28;
      const kind: Particle["kind"] = i % 3 === 0 ? "ribbon" : i % 3 === 1 ? "rect" : "dot";
      return {
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist + 40 + (i % 4) * 18,
        rotate: (i * 47) % 360,
        delay: (i % 8) * 0.035,
        duration: 1.15 + (i % 5) * 0.12,
        size: kind === "dot" ? 5 + (i % 3) : 7 + (i % 5),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        kind,
      };
    });
  }, [active, reduceMotion]);

  if (particles.length === 0) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p) => (
        <motion.span
          key={p.id}
          className="absolute left-1/2 top-[38%]"
          initial={{ x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }}
          animate={{
            x: p.x,
            y: p.y + 70,
            opacity: [1, 1, 0],
            scale: [1, 1.05, 0.35],
            rotate: p.rotate + 140,
          }}
          transition={{ duration: p.duration, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{
            width: p.kind === "ribbon" ? p.size * 0.45 : p.size,
            height: p.kind === "ribbon" ? p.size * 1.6 : p.size,
            borderRadius: p.kind === "dot" ? 999 : p.kind === "ribbon" ? 2 : 3,
            background: p.color,
          }}
        />
      ))}
    </div>
  );
}

function useCountUp(target: number, enabled: boolean) {
  const [value, setValue] = useState(enabled ? 0 : target);
  useEffect(() => {
    if (!enabled) {
      setValue(target);
      return;
    }
    const t0 = performance.now();
    const dur = 780;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - p) ** 3;
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled]);
  return value;
}

/**
 * CompleteScreen — Module done celebration.
 */
export function CompleteScreen({ screen }: CompleteScreenProps) {
  const p = screen.payload ?? {};
  const xp = useTutorSessionXpStore((s) => s.xp);
  const score = useTutorSessionXpStore((s) => s.score);
  const correctCount = useTutorSessionXpStore((s) => s.correctCount);
  const wrongCount = useTutorSessionXpStore((s) => s.wrongCount);
  const passedPractice = practiceMeetsMinimum(correctCount, wrongCount);
  const accuracy = sessionAccuracyPercent(correctCount, wrongCount);
  const reduceMotion = usePrefersReducedMotion();
  const title = passedPractice ? (p.title ?? "Module complete") : "Not quite yet";
  const subtitle = passedPractice
    ? (p.subtitle ?? p.message ?? "You finished this module. Keep the momentum.")
    : `Hit at least ${PRACTICE_PASS_PERCENT}% on quizzes and activities to pass. Retry the module, then come back.`;

  const shownScore = useCountUp(score, passedPractice && !reduceMotion);
  const shownXp = useCountUp(xp, passedPractice && !reduceMotion);
  const shownCorrect = useCountUp(correctCount, passedPractice && !reduceMotion);

  const stats = [
    { label: "Score", value: String(shownScore) },
    { label: "XP", value: String(shownXp) },
    { label: "Correct", value: String(shownCorrect) },
    ...(accuracy != null ? [{ label: "Accuracy", value: `${accuracy}%` }] : []),
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 pb-[6.5rem] pt-16 text-center"
      style={{ fontFamily: "var(--font-app)" }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: passedPractice
            ? "radial-gradient(ellipse 70% 55% at 50% 38%, color-mix(in oklab, hsl(var(--success)) 18%, transparent), transparent 68%)"
            : "radial-gradient(ellipse 70% 55% at 50% 38%, color-mix(in oklab, hsl(var(--blue)) 12%, transparent), transparent 68%)",
        }}
      />

      {passedPractice ? <ConfettiBurst active /> : null}

      {passedPractice ? (
        <>
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[38%] h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[color:color-mix(in_oklab,hsl(var(--success))_35%,transparent)]"
            initial={{ scale: 0.4, opacity: 0.55 }}
            animate={{ scale: 2.4, opacity: 0 }}
            transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[38%] h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[color:color-mix(in_oklab,hsl(var(--success))_25%,transparent)]"
            initial={{ scale: 0.45, opacity: 0.4 }}
            animate={{ scale: 1.85, opacity: 0 }}
            transition={{ duration: 1.35, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          />
        </>
      ) : null}

      <motion.div
        initial={reduceMotion ? false : { scale: 0.55, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 16, delay: 0.06 }}
        className={cn(
          "relative mb-7 flex h-[5.5rem] w-[5.5rem] items-center justify-center rounded-full",
          passedPractice
            ? "bg-[color:color-mix(in_oklab,hsl(var(--success))_18%,var(--s2))] text-[color:hsl(var(--success))] shadow-[0_18px_40px_-18px_color-mix(in_oklab,hsl(var(--success))_55%,transparent)]"
            : "bg-[color:var(--s2)] text-[color:var(--t2)]",
        )}
      >
        {passedPractice ? (
          <motion.span
            className="absolute inset-0 rounded-full"
            animate={reduceMotion ? undefined : { scale: [1, 1.08, 1] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            style={{
              boxShadow: "inset 0 0 0 1px color-mix(in oklab, hsl(var(--success)) 40%, transparent)",
            }}
          />
        ) : null}
        {passedPractice ? (
          <motion.span
            initial={reduceMotion ? false : { scale: 0.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.18 }}
          >
            <Check className="h-10 w-10" strokeWidth={2.6} />
          </motion.span>
        ) : (
          <span className="text-3xl font-bold leading-none">!</span>
        )}
      </motion.div>

      {passedPractice ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
        >
          <Sparkles className="h-3 w-3 text-[color:hsl(var(--success))]" aria-hidden />
          Module cleared
        </motion.div>
      ) : null}

      <motion.h1
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-[22rem] text-[1.85rem] font-bold leading-[1.15] tracking-tight text-[color:var(--t1)] sm:text-[2.15rem]"
      >
        {title}
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="mt-3 max-w-[26rem] text-[15px] leading-[1.7] text-[color:var(--t2)]"
      >
        {subtitle}
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.4 }}
        className="mt-8 flex flex-wrap justify-center gap-2.5"
      >
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.44 + i * 0.06, duration: 0.35 }}
            className="min-w-[5.5rem] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
              {stat.label}
            </div>
            <div className="mt-1 text-[1.2rem] font-bold tabular-nums text-[color:var(--t1)]">
              {stat.value}
            </div>
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}
