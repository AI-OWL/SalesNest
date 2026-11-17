"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Clapperboard, RotateCcw } from "lucide-react";
import Confetti from "@/components/ui/motion-confetti";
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
 * CompleteScreen — Module celebration (pass) or Film Room coaching (fail).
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
  const title = passedPractice ? (p.title ?? "Module complete") : "Film Room";
  const subtitle = passedPractice
    ? (p.subtitle ??
      p.message ??
      "You cleared the drills. Portal XP is locked in. Keep the momentum.")
    : `Missed the ${PRACTICE_PASS_PERCENT}% bar. No shame: this is game tape. Rematch re-runs the lessons, then gives you alternate check questions so you cannot memorize the last set.`;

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
            : "radial-gradient(ellipse 70% 55% at 50% 38%, color-mix(in oklab, var(--a) 14%, transparent), transparent 68%)",
        }}
      />

      {passedPractice ? (
        <Confetti
          autoFire
          fill
          showTrigger={false}
          particleCount={70}
          startVelocity={28}
          spread={110}
          duration={2.6}
        />
      ) : null}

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
            : "bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s2))] text-[color:var(--a)]",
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
          <Clapperboard className="h-9 w-9" strokeWidth={2.2} aria-hidden />
        )}
      </motion.div>

      {passedPractice ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="mb-3 inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
        >
          Module cleared
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
        >
          <RotateCcw className="size-3" aria-hidden />
          Instant rematch
        </motion.div>
      )}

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
        className="mt-3 max-w-[26rem] text-sn-base leading-[1.7] text-[color:var(--t2)]"
      >
        {subtitle}
      </motion.p>

      {!passedPractice ? (
        <motion.ul
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.36, duration: 0.35 }}
          className="mt-5 max-w-[26rem] space-y-2 text-left text-sn-sm leading-relaxed text-[color:var(--t2)]"
        >
          <li className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2.5">
            <span className="font-semibold text-[color:var(--t1)]">Deal-breaker moment.</span>{" "}
            Find where the quiz or drill slipped. That is the call moment to fix.
          </li>
          <li className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2.5">
            <span className="font-semibold text-[color:var(--t1)]">30-second fix.</span>{" "}
            Re-read the Steal-this rule on the lesson you missed. Say the winning line out loud once.
          </li>
          <li className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2.5">
            <span className="font-semibold text-[color:var(--t1)]">Rematch.</span>{" "}
            Hit Rematch below. You re-do the lessons, then face alternate quiz questions (not the same ones).
          </li>
        </motion.ul>
      ) : null}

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
            <div className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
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
