"use client";

import { useEffect, useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, X } from "lucide-react";
import {
  fetchPersonalizedQuiz,
  submitPersonalizedQuiz,
} from "@/features/hatch-learning/api";
import { cn } from "@/lib/utils";
import type { QuizScreen } from "../screenFlowTypes";

type OptionItem = { text: string; correct?: boolean };

export interface MCQProps {
  screen: QuizScreen;
  moduleId?: string;
  /** Called when step is done. Pass false when user picked wrong (nav bar shows red). */
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
}

/** Drop dash/hyphen punctuation from feedback copy. */
function cleanFeedbackText(raw: string): string {
  return raw
    .replace(/\s*[—–―]\s*/g, ". ")
    .replace(/\s+-\s+/g, ". ")
    .replace(/-/g, " ")
    .replace(/\.\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Generic / fluff lines that don't explain the principle. */
function isVagueFeedback(raw: string | null | undefined): boolean {
  const t = cleanFeedbackText(raw || "").toLowerCase();
  if (!t) return true;
  if (t.length < 24) return true;
  if (
    /^(right|correct|nice|great|good|yes)\b/.test(t) &&
    t.length < 90
  ) {
    return true;
  }
  if (/clear,? customer.?focused,? and conversational/.test(t)) return true;
  if (/review the lesson and try again/.test(t)) return true;
  if (/simpler,? buyer.?centered approach/.test(t)) return true;
  if (/that'?s the bar/.test(t)) return true;
  if (/lead with buyer language and invite dialogue/.test(t)) return true;
  return false;
}

function whyCorrectFallback(correctText: string): string {
  const answer = cleanFeedbackText(correctText).replace(/\.$/, "");
  if (!answer) {
    return "Why this is correct: it keeps the buyer in the center and opens a real conversation instead of a pitch.";
  }
  return `Why this is correct: ${answer}. That move keeps the buyer in the center and invites dialogue.`;
}

function whyWrongFallback(wrongText: string, correctText: string): string {
  const wrong = cleanFeedbackText(wrongText).replace(/\.$/, "");
  const right = cleanFeedbackText(correctText).replace(/\.$/, "");
  if (wrong && right) {
    return `Why that is wrong: ${wrong} pulls attention off the buyer. Stronger move: ${right}.`;
  }
  if (right) {
    return `Why that is wrong: that choice skips buyer focus. Stronger move: ${right}.`;
  }
  return "Why that is wrong: that choice skips buyer focus. Prefer a clearer conversational move that invites dialogue.";
}

/**
 * MCQ — choose one answer.
 * Feedback is always a concrete why-correct / why-wrong explanation.
 */
export function MCQ({ screen, onComplete, onWrong, moduleId }: MCQProps) {
  const isDynamic = Boolean(screen.payload.dynamicPerLearner);
  const [loading, setLoading] = useState(isDynamic);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveQuiz, setLiveQuiz] = useState<{
    question: string;
    options: string[];
    correctIndex: number;
    feedbackRight?: string;
    feedbackWrong?: string;
  } | null>(null);

  useEffect(() => {
    if (!isDynamic || !moduleId?.trim()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchPersonalizedQuiz(moduleId, screen.id)
      .then((res) => {
        if (cancelled || !res.data) return;
        setLiveQuiz({
          question: res.data.question,
          options: res.data.options ?? [],
          correctIndex: res.data.correctIndex ?? 0,
          feedbackRight: res.data.feedbackRight ?? undefined,
          feedbackWrong: res.data.feedbackWrong ?? undefined,
        });
        setLoadError(null);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load your quiz. Try refreshing.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isDynamic, moduleId, screen.id]);

  const question = liveQuiz?.question ?? screen.payload.question;
  const rawOptions = liveQuiz?.options ?? screen.payload.options;
  const correctIndex = liveQuiz?.correctIndex ?? screen.payload.correctIndex ?? 0;
  const feedbackRightRaw =
    liveQuiz?.feedbackRight ??
    screen.payload.feedbackRight ??
    (screen.payload as { explanation?: string }).explanation;
  const feedbackWrongRaw =
    liveQuiz?.feedbackWrong ?? screen.payload.feedbackWrong;

  const options = useMemo((): OptionItem[] => {
    if (!rawOptions?.length) return [];
    if (typeof rawOptions[0] === "string") {
      return (rawOptions as string[]).map((text, i) => ({
        text,
        correct: i === correctIndex,
      }));
    }
    return (rawOptions as OptionItem[]).map((opt) => ({
      text: opt.text,
      correct: opt.correct ?? false,
    }));
  }, [rawOptions, correctIndex]);

  const correctOptionText =
    options.find((o) => o.correct)?.text ??
    options[correctIndex]?.text ??
    "";

  const [chosen, setChosen] = useState<number | null>(null);
  const [wrongThenReveal, setWrongThenReveal] = useState<number | null>(null);

  const answeredCorrect = chosen !== null && Boolean(options[chosen]?.correct);
  const answeredWrongReveal = wrongThenReveal !== null;
  const answered = answeredCorrect || answeredWrongReveal;

  const feedbackRight = useMemo(() => {
    if (!isVagueFeedback(feedbackRightRaw)) {
      return cleanFeedbackText(feedbackRightRaw || "");
    }
    return whyCorrectFallback(correctOptionText);
  }, [feedbackRightRaw, correctOptionText]);

  const feedbackWrong = useMemo(() => {
    const wrongText =
      wrongThenReveal != null ? options[wrongThenReveal]?.text ?? "" : "";
    if (!isVagueFeedback(feedbackWrongRaw)) {
      return cleanFeedbackText(feedbackWrongRaw || "");
    }
    return whyWrongFallback(wrongText, correctOptionText);
  }, [feedbackWrongRaw, wrongThenReveal, options, correctOptionText]);

  function pick(idx: number) {
    if (answeredCorrect || answeredWrongReveal) return;

    if (options[idx].correct) {
      setChosen(idx);
      if (isDynamic && moduleId?.trim()) {
        void submitPersonalizedQuiz(moduleId, screen.id, idx).catch(() => undefined);
      }
      onComplete();
    } else {
      setChosen(idx);
      setWrongThenReveal(idx);
      onWrong?.();
      onComplete(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-[color:var(--t2)]">
        <Loader2 className="h-8 w-8 animate-spin text-[color:var(--blue)]" />
        <p className="text-sm">Generating your personalized question…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center text-sm text-red-400">
        {loadError}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: "easeOut" }}
      className="mx-auto flex w-full max-w-[var(--lesson-content-max,640px)] flex-1 flex-col items-center px-6 pb-[100px] pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24"
      style={{ fontFamily: "var(--font-app)" }}
    >
      <h2 className="mb-8 max-w-[34rem] text-center text-[1.25rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.4rem]">
        {question}
      </h2>

      <div className="flex w-full flex-col gap-3">
        {options.map((opt: OptionItem, idx: number) => {
          const isChosen = chosen === idx;
          const isCorrectOption = Boolean(opt.correct);
          const isCorrect = Boolean(isChosen && isCorrectOption);
          const isWrong = Boolean(answeredWrongReveal && isChosen && !isCorrectOption);
          const isRevealedCorrect = Boolean(answeredWrongReveal && isCorrectOption);
          const isOff = Boolean(answered && !isCorrect && !isWrong && !isRevealedCorrect);

          return (
            <Option
              key={idx}
              letter={String.fromCharCode(65 + idx)}
              text={opt.text}
              isCorrect={isCorrect || isRevealedCorrect}
              isWrong={isWrong}
              isOff={isOff}
              disabled={answered}
              onClick={() => pick(idx)}
            />
          );
        })}
      </div>

      {answeredCorrect ? (
        <QuizFeedback tone="correct" body={feedbackRight} />
      ) : null}

      {answeredWrongReveal ? (
        <QuizFeedback tone="wrong" body={feedbackWrong} />
      ) : null}
    </motion.div>
  );
}

function QuizFeedback({
  tone,
  body,
}: {
  tone: "correct" | "wrong";
  body: string;
}) {
  const text = body.trim();
  if (!text) return null;
  const isCorrect = tone === "correct";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="mt-8 w-full max-w-[34rem] text-left sm:text-center"
      role="status"
      aria-live="polite"
    >
      <p
        className={cn(
          "inline-flex items-center gap-1.5 text-sm font-semibold",
          isCorrect ? "text-[color:var(--blue)]" : "text-[color:var(--t2)]",
        )}
      >
        {isCorrect ? (
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
        ) : (
          <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
        )}
        {isCorrect ? "Why it's correct" : "Why that's wrong"}
      </p>
      <p className="mt-2 text-[0.98rem] leading-relaxed text-[color:var(--t1)]">
        {text}
      </p>
    </motion.div>
  );
}

interface OptionProps {
  letter: string;
  text: string;
  isCorrect: boolean;
  isWrong: boolean;
  isOff: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function Option({ letter, text, isCorrect, isWrong, isOff, disabled, onClick }: OptionProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled || isOff}
      animate={
        isWrong
          ? { x: [0, -4, 4, -3, 3, 0] }
          : isCorrect
            ? { scale: [1, 1.015, 1] }
            : { x: 0, scale: 1 }
      }
      transition={
        isWrong
          ? { duration: 0.28 }
          : isCorrect
            ? { duration: 0.3, ease: "easeOut" }
            : undefined
      }
      className={cn(
        "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35",
        isCorrect &&
          "border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]",
        isWrong &&
          "border-[color:hsl(var(--destructive)/0.35)] bg-[color:hsl(var(--destructive)/0.06)]",
        !isCorrect &&
          !isWrong &&
          "border-[color:var(--line2)] bg-[color:var(--s1)] hover:border-[color:var(--line1)] hover:bg-[color:var(--s2)]",
        isOff && "pointer-events-none opacity-40",
        (disabled || isOff) && "cursor-default",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold",
          isCorrect && "bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s2))] text-[color:var(--blue)]",
          isWrong && "bg-[color:hsl(var(--destructive)/0.16)] text-[color:hsl(var(--destructive))]",
          !isCorrect && !isWrong && "bg-[color:var(--s2)] text-[color:var(--t2)]",
        )}
      >
        {isCorrect ? <Check className="h-4 w-4" strokeWidth={2.5} /> : letter}
      </span>
      <span className="flex-1 text-[0.95rem] leading-snug text-[color:var(--t1)]">
        {text}
      </span>
    </motion.button>
  );
}
