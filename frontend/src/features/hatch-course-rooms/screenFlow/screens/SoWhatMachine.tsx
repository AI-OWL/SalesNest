"use client";

/**
 * So What? Drill — structured 4-step ladder (feature → surface → deeper → core).
 * One question, one input, one primary action per step. No chat chrome.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { authFetch } from "@/lib/api/authFetch";
import { cn } from "@/lib/utils";
import type { SoWhatScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";
const easeOut = [0.22, 1, 0.36, 1] as const;

export interface SoWhatMachineProps {
  screen: SoWhatScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  showActivityPill?: boolean;
  variant?: "learner" | "admin";
}

const STEPS = [
  {
    id: "feature",
    label: "Feature",
    title: "Name one product feature",
    helper: "Use a real capability from your company — something a buyer would recognize.",
    placeholder: "e.g. Hatch roleplay",
    cta: "Check feature",
  },
  {
    id: "surface",
    label: "Surface",
    title: "So what does that mean for the buyer?",
    helper: "Day-to-day win: what do they gain or avoid?",
    placeholder: "They gain / avoid…",
    cta: "Submit answer",
  },
  {
    id: "deeper",
    label: "Deeper",
    title: "So what becomes possible?",
    helper: "What can they do now that they could not before — or what breaks without it?",
    placeholder: "Now they can… / Without it…",
    cta: "Submit answer",
  },
  {
    id: "core",
    label: "Core",
    title: "So why would they pay?",
    helper: "Name the outcome that protects their pipeline, time, or revenue.",
    cta: "Submit answer",
    placeholder: "They pay to…",
  },
] as const;

type GradeResult = {
  passed: boolean;
  score: number;
  feedback: string;
  tip?: string;
  dna_alignment?: string;
  model_answer?: string;
  why?: string;
};

type FailCoach = {
  feedback: string;
  tip?: string;
  modelAnswer?: string;
  why?: string;
};

function gradeAllowsAdvance(grade: GradeResult | null | undefined): boolean {
  if (!grade || typeof grade !== "object") return false;
  if (grade.passed !== true) return false;
  const score = Number(grade.score);
  return Number.isFinite(score) && score >= 75;
}

const FEATURE_HINT =
  "Write a real product feature from your company, something buyers would recognize from how you sell.";
const ANSWER_HINT =
  "Write this in terms of your company: what your buyers gain, avoid, or pay for.";

function friendlyGradeError(raw: string | null | undefined, kind: "feature" | "ladder"): string {
  const t = (raw || "").trim();
  if (!t) return kind === "feature" ? FEATURE_HINT : ANSWER_HINT;
  if (/not\s*found|status\s*404|failed with status|internal server|unauthorized|forbidden|network/i.test(t)) {
    return kind === "feature" ? FEATURE_HINT : ANSWER_HINT;
  }
  return t;
}

function stripDashPunctuation(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, ". ")
    .replace(/\s+-\s+/g, ". ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

function failCoachFromGrade(grade: GradeResult | null | undefined, fallback: string): FailCoach {
  return {
    feedback: stripDashPunctuation((grade?.feedback || "").trim() || fallback),
    tip: stripDashPunctuation((grade?.tip || "").trim().replace(/^tip:\s*/i, "")) || undefined,
    modelAnswer: stripDashPunctuation((grade?.model_answer || "").trim()) || undefined,
    why: stripDashPunctuation((grade?.why || "").trim()) || undefined,
  };
}

function looksLikeGibberish(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  if (!t) return true;
  const words = t.match(/[a-z0-9']+/g) ?? [];
  if (!words.length) return true;
  const junk = new Set(["asdf", "qwerty", "test", "lol", "ok", "abc", "blah", "foo", "bar", "xxx", "zzz", "idk"]);
  if (words.every((w) => junk.has(w) || w.length <= 2)) return true;
  let suspicious = 0;
  for (const w of words) {
    if (w.length < 4) continue;
    const vowels = (w.match(/[aeiou]/g) ?? []).length;
    const vRatio = vowels / w.length;
    if (vRatio < 0.22) suspicious += 1;
    if (/[bcdfghjklmnpqrstvwxyz]{4,}/.test(w)) suspicious += 1;
    if (/(.)\1{3,}/.test(w)) suspicious += 1;
  }
  const longWords = words.filter((w) => w.length >= 5);
  if (longWords.length && suspicious >= Math.max(1, longWords.length)) return true;
  if (longWords.length >= 2 && suspicious >= 2) return true;
  return false;
}

function validateFeatureLine(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 2) return null;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2) return "Use at least two words (e.g. “live call coaching”).";
  if (t.length < 8) return "Add a little more so it’s clearly a real feature.";
  if (looksLikeGibberish(t)) return "That looks like random characters. Name a real product feature.";
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.5) return "Use letters, not just symbols or numbers.";
  return null;
}

function validateDrillAnswer(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 12) return "A bit more detail. Aim for at least one full sentence.";
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 3) return "Use at least three words so your answer is concrete.";
  if (looksLikeGibberish(t)) return "That doesn’t look like a real answer. Try describing the buyer outcome.";
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.45) return "Use mostly words (not symbols or numbers only).";
  return null;
}

export function SoWhatMachine({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  showActivityPill = true,
  variant = "learner",
}: SoWhatMachineProps) {
  void showActivityPill;
  const { featurePrompt, soWhatPrompts } = screen.payload;
  const ladderPrompts = (soWhatPrompts as [string, string, string]) ?? [
    STEPS[1].title,
    STEPS[2].title,
    STEPS[3].title,
  ];
  const compact = variant === "admin";

  /** 0 = feature, 1–3 = ladder levels */
  const [stepIndex, setStepIndex] = useState(0);
  const [feature, setFeature] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [fail, setFail] = useState<FailCoach | null>(null);
  const [grading, setGrading] = useState(false);
  const [done, setDone] = useState(false);
  const [passNote, setPassNote] = useState<string | null>(null);

  const payloadKey = `${featurePrompt ?? ""}|${ladderPrompts.join("|")}`;
  useEffect(() => {
    setStepIndex(0);
    setFeature("");
    setAnswers([]);
    setDraft("");
    setFail(null);
    setGrading(false);
    setDone(false);
    setPassNote(null);
  }, [payloadKey]);

  const stepMeta = STEPS[stepIndex] ?? STEPS[0];
  const questionTitle =
    stepIndex === 0
      ? featurePrompt?.trim() || stepMeta.title
      : ladderPrompts[stepIndex - 1] || stepMeta.title;

  const inputValue = stepIndex === 0 ? feature : draft;
  const localErr =
    stepIndex === 0
      ? inputValue.trim().length >= 2
        ? validateFeatureLine(inputValue)
        : null
      : inputValue.trim().length >= 1
        ? validateDrillAnswer(inputValue)
        : null;
  const canSubmit = Boolean(inputValue.trim()) && !localErr && !grading && !done;

  function setInput(value: string) {
    setFail(null);
    setPassNote(null);
    if (stepIndex === 0) setFeature(value);
    else setDraft(value);
  }

  async function submit() {
    if (!canSubmit) {
      if (localErr) setFail({ feedback: localErr });
      return;
    }
    setFail(null);
    setPassNote(null);
    setGrading(true);

    try {
      if (stepIndex === 0) {
        const res = await authFetch<GradeResult>("/api/hatch/learn/activities/so-what/grade", {
          method: "POST",
          body: JSON.stringify({
            phase: "feature",
            feature: feature.trim(),
            level: 0,
            prompt: "",
            answer: "",
            previous_answers: [],
          }),
        });
        if (res.error || !res.data) {
          setFail({ feedback: friendlyGradeError(res.error, "feature") });
          return;
        }
        if (!gradeAllowsAdvance(res.data)) {
          setFail(failCoachFromGrade(res.data, FEATURE_HINT));
          onWrong?.();
          return;
        }
        onCorrect?.();
        setPassNote(res.data.feedback?.trim() || "Got it. Now push to buyer value.");
        setDraft("");
        setStepIndex(1);
        return;
      }

      const level = stepIndex - 1;
      const answerText = draft.trim();
      const res = await authFetch<GradeResult>("/api/hatch/learn/activities/so-what/grade", {
        method: "POST",
        body: JSON.stringify({
          phase: "ladder",
          feature: feature.trim(),
          level,
          prompt: ladderPrompts[level] ?? "",
          answer: answerText,
          previous_answers: answers,
        }),
      });
      if (res.error || !res.data) {
        setFail({ feedback: friendlyGradeError(res.error, "ladder") });
        onWrong?.();
        return;
      }
      if (!gradeAllowsAdvance(res.data)) {
        setFail(failCoachFromGrade(res.data, ANSWER_HINT));
        setDraft("");
        onWrong?.();
        return;
      }

      const nextAnswers = [...answers, answerText];
      setAnswers(nextAnswers);
      setDraft("");
      onCorrect?.();
      setPassNote(res.data.feedback?.trim() || "Nice. That lands.");

      if (nextAnswers.length >= 3) {
        setDone(true);
        onComplete();
      } else {
        setStepIndex(stepIndex + 1);
      }
    } finally {
      setGrading(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey && !grading) {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[520px] flex-col",
        compact ? "px-1 py-2" : "px-5 pb-8 pt-10 sm:px-6 sm:pt-12",
      )}
      style={{ fontFamily: fontApp }}
    >
      {/* Title + step tracker */}
      <header className="mb-8">
        <h2 className="text-[1.35rem] font-semibold tracking-tight text-[color:var(--t1)]">
          So What? Drill
        </h2>
        <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Turn a feature into the reason a buyer pays — four short steps.
        </p>

        <ol className="mt-5 flex items-center gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => {
            const complete = done || i < stepIndex || (i > 0 && i <= answers.length);
            const current = !done && i === stepIndex;
            return (
              <li key={s.id} className="flex min-w-0 flex-1 flex-col items-stretch gap-1.5">
                <div
                  className={cn(
                    "h-1 rounded-full transition-colors",
                    complete || current ? "bg-[color:var(--blue)]" : "bg-[color:var(--s3)]",
                  )}
                />
                <span
                  className={cn(
                    "truncate text-[0.65rem] font-medium",
                    current ? "text-[color:var(--t1)]" : "text-[color:var(--t3)]",
                  )}
                >
                  {i + 1}. {s.label}
                </span>
              </li>
            );
          })}
        </ol>
      </header>

      <AnimatePresence mode="wait">
        {done ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: easeOut }}
            className="rounded-2xl border border-[color:var(--gb)] bg-[color:var(--gt)] px-5 py-6"
          >
            <div className="flex items-center gap-2 text-[color:var(--g)]">
              <Check className="size-5" strokeWidth={2.5} aria-hidden />
              <p className="text-sn-base font-semibold">Value prop found</p>
            </div>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Lead with this buyer outcome on your next call. Hit Continue when you are ready.
            </p>
            {feature || answers.length ? (
              <ul className="mt-4 space-y-2 border-t border-[color:var(--gb)] pt-4">
                <LadderLine label="Feature" text={feature} />
                {answers.map((a, i) => (
                  <LadderLine key={i} label={STEPS[i + 1]?.label ?? `L${i + 1}`} text={a} />
                ))}
              </ul>
            ) : null}
          </motion.div>
        ) : (
          <motion.div
            key={`step-${stepIndex}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: easeOut }}
            className="flex flex-col"
          >
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
              Step {stepIndex + 1} of {STEPS.length}
            </p>
            <h3 className="mt-2 text-[1.25rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
              {questionTitle}
            </h3>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              {stepMeta.helper}
            </p>

            {stepIndex > 0 && feature ? (
              <p className="mt-4 rounded-xl bg-[color:var(--s2)] px-3.5 py-2.5 text-sn-sm text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t3)]">Feature · </span>
                {feature}
              </p>
            ) : null}

            <label className="mt-6 block">
              <span className="sr-only">{stepMeta.label} answer</span>
              <input
                autoFocus
                type="text"
                value={inputValue}
                disabled={grading}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder={stepMeta.placeholder}
                className={cn(
                  "w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]",
                  "px-4 py-3.5 text-[0.95rem] text-[color:var(--t1)] outline-none",
                  "placeholder:text-[color:var(--t3)]",
                  "focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]",
                  grading && "opacity-70",
                )}
              />
            </label>

            <button
              type="button"
              onClick={() => void submit()}
              disabled={!canSubmit}
              className={cn(
                "mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sn-base font-semibold transition-colors",
                canSubmit
                  ? "bg-[color:var(--blue)] text-white hover:brightness-105"
                  : "cursor-not-allowed bg-[color:var(--s3)] text-[color:var(--t3)]",
              )}
            >
              {grading ? "Checking…" : stepMeta.cta}
              {!grading ? <ArrowRight className="size-4" aria-hidden /> : null}
            </button>

            {passNote && !fail ? (
              <p className="mt-3 text-sn-sm text-[color:var(--g)]">{passNote}</p>
            ) : null}

            {fail ? <FailPanel coach={fail} /> : null}

            {answers.length > 0 ? (
              <div className="mt-8 border-t border-[color:var(--line2)] pt-5">
                <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  Your ladder so far
                </p>
                <ul className="mt-3 space-y-2">
                  <LadderLine label="Feature" text={feature} />
                  {answers.map((a, i) => (
                    <LadderLine key={i} label={STEPS[i + 1]?.label ?? `L${i + 1}`} text={a} />
                  ))}
                </ul>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LadderLine({ label, text }: { label: string; text: string }) {
  return (
    <li className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
      <span className="font-medium text-[color:var(--t3)]">{label} · </span>
      {text}
    </li>
  );
}

function FailPanel({ coach }: { coach: FailCoach }) {
  return (
    <div
      className="mt-4 rounded-xl border border-[color:var(--ab)] bg-[color:var(--at)] px-4 py-3.5"
      role="alert"
    >
      <p className="text-sn-sm font-medium leading-relaxed text-[color:var(--t1)]">{coach.feedback}</p>
      {coach.tip ? (
        <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">Try this: {coach.tip}</p>
      ) : null}
      {coach.modelAnswer ? (
        <div className="mt-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
            Strong answer
          </p>
          <p className="mt-1 text-sn-sm font-semibold leading-relaxed text-[color:var(--t1)]">
            {coach.modelAnswer}
          </p>
          {coach.why ? (
            <p className="mt-1.5 text-[0.8rem] leading-relaxed text-[color:var(--t2)]">
              Why this works: {coach.why}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
