"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, X } from "lucide-react";
import {
  explainQuizChoice,
  fetchPersonalizedQuiz,
  submitPersonalizedQuiz,
  submitQuizSessionScore,
} from "@/features/hatch-learning/api";
import { cn } from "@/lib/utils";
import type { LessonFooterNavHandlers, QuizQuestionPayload, QuizScreen } from "../screenFlowTypes";

type OptionItem = { text: string; correct?: boolean };

const PRE_ASSESSMENT_QUESTION_COUNT = 5;

function quizHasFollowUp(questionCount: number, qIdx: number): boolean {
  return qIdx + 1 < questionCount;
}

export interface MCQProps {
  screen: QuizScreen;
  moduleId?: string;
  /** Called when step is done. Pass false when user picked wrong (nav bar shows red). */
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  /** Unlock the lesson footer after this question is answered. */
  onAnswered?: () => void;
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void;
  reviewLocked?: boolean;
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

function stripFeedbackHeading(raw: string): string {
  return raw
    .replace(
      /^\s*(why this is correct|why it'?s correct|why that is wrong|why that'?s wrong)\s*:\s*/i,
      "",
    )
    .trim();
}

/** Generic / fluff lines that don't explain THIS question and answer. */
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
  if (/keeps the buyer in the center/.test(t)) return true;
  if (/invites (a real )?(dialogue|conversation)/.test(t)) return true;
  if (/skips buyer focus/.test(t)) return true;
  if (/pulls attention off the buyer/.test(t)) return true;
  return false;
}

function groundedFallback(
  _question: string,
  chosenText: string,
  correctText: string,
  isCorrect: boolean,
): string {
  const right = cleanFeedbackText(correctText).replace(/\.$/, "");
  const pick = cleanFeedbackText(chosenText).replace(/\.$/, "");
  if (isCorrect) {
    return right ? `Right move here: ${right}.` : "That choice matches what this question is testing.";
  }
  if (pick && right) return `${pick} misses. Stronger: ${right}.`;
  if (right) return `That misses. Stronger: ${right}.`;
  return "That misses what this question is asking.";
}

/**
 * MCQ — choose one answer.
 * Feedback is always a concrete why-correct / why-wrong explanation.
 */
export function MCQ({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  onAnswered,
  onRegisterTutorNav,
  moduleId,
  reviewLocked = false,
}: MCQProps) {
  const isDynamic = Boolean(screen.payload.dynamicPerLearner);
  const [loading, setLoading] = useState(isDynamic);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveQuiz, setLiveQuiz] = useState<{
    question: string;
    options: string[];
    correctIndex: number;
    feedbackRight?: string;
    feedbackWrong?: string;
    questions?: QuizQuestionPayload[];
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
          questions: res.data.questions,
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

  const questionSet = useMemo((): QuizQuestionPayload[] => {
    const fromLive = liveQuiz?.questions;
    const fromPayload = screen.payload.questions;
    const raw =
      fromLive && fromLive.length > 0
        ? fromLive
        : fromPayload && fromPayload.length > 0
          ? fromPayload
          : [
              {
                question: liveQuiz?.question ?? screen.payload.question,
                options: liveQuiz?.options ?? screen.payload.options,
                correctIndex: liveQuiz?.correctIndex ?? screen.payload.correctIndex ?? 0,
                feedbackRight:
                  liveQuiz?.feedbackRight ??
                  screen.payload.feedbackRight ??
                  screen.payload.explanation,
                feedbackWrong: liveQuiz?.feedbackWrong ?? screen.payload.feedbackWrong,
              },
            ];
    return raw.filter((q) => Boolean(q?.question)).slice(0, PRE_ASSESSMENT_QUESTION_COUNT);
  }, [liveQuiz, screen.payload]);

  const [qIdx, setQIdx] = useState(0);
  const [missed, setMissed] = useState(0);
  const [answers, setAnswers] = useState<
    Record<number, { chosen: number; wrongThenReveal: number | null; liveExplain: string | null }>
  >({});
  const finishedRef = useRef(false);
  const [sessionPassed, setSessionPassed] = useState(false);
  const current = questionSet[Math.min(qIdx, Math.max(questionSet.length - 1, 0))] ?? questionSet[0];
  const question = current?.question ?? "";
  const rawOptions = current?.options;
  const correctIndex =
    current?.correctIndex ?? current?.correct_answer ?? current?.correct_index ?? 0;
  const feedbackRightRaw = current?.feedbackRight ?? current?.explanation;
  const feedbackWrongRaw = current?.feedbackWrong;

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
  const [liveExplain, setLiveExplain] = useState<string | null>(null);
  const [explainPending, setExplainPending] = useState(false);
  const autoAdvanceRef = useRef(false);

  const answeredCorrect = chosen !== null && Boolean(options[chosen]?.correct);
  const answeredWrongReveal = wrongThenReveal !== null;
  const answered = answeredCorrect || answeredWrongReveal;
  const qIdxRef = useRef(qIdx);
  const missedRef = useRef(missed);
  const questionCountRef = useRef(questionSet.length);
  const answeredCorrectRef = useRef(answeredCorrect);
  qIdxRef.current = qIdx;
  missedRef.current = missed;
  questionCountRef.current = questionSet.length;
  answeredCorrectRef.current = answeredCorrect;

  const resolvedCorrectIndex = useMemo(() => {
    const fromFlags = options.findIndex((o) => o.correct);
    return fromFlags >= 0 ? fromFlags : correctIndex;
  }, [options, correctIndex]);

  const fallbackExplain = useCallback(
    (idx: number, isCorrect: boolean): string => {
      const stored = isCorrect ? feedbackRightRaw : feedbackWrongRaw;
      if (!isVagueFeedback(stored)) {
        return cleanFeedbackText(stripFeedbackHeading(stored || ""));
      }
      return groundedFallback(
        question,
        options[idx]?.text ?? "",
        correctOptionText,
        isCorrect,
      );
    },
    [feedbackRightRaw, feedbackWrongRaw, question, options, correctOptionText],
  );

  useEffect(() => {
    if (chosen === null || !options.length) return;
    const isCorrect = Boolean(options[chosen]?.correct);
    const optionTexts = options.map((o) => o.text);
    const fallback = fallbackExplain(chosen, isCorrect);
    let cancelled = false;

    if (!moduleId?.trim()) {
      setLiveExplain(fallback);
      setExplainPending(false);
      return;
    }

    void (async () => {
      try {
        const res = await explainQuizChoice(moduleId, {
          question,
          options: optionTexts,
          correctIndex: resolvedCorrectIndex,
          chosenIndex: chosen,
        });
        const text = cleanFeedbackText(
          stripFeedbackHeading(res.data?.feedback || ""),
        );
        if (cancelled) return;
        setLiveExplain(text && !isVagueFeedback(text) ? text : fallback);
      } catch {
        if (!cancelled) setLiveExplain(fallback);
      }
      if (!cancelled) setExplainPending(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    chosen,
    options,
    question,
    resolvedCorrectIndex,
    moduleId,
    fallbackExplain,
  ]);

  useEffect(() => {
    if (chosen === null || liveExplain == null) return;
    setAnswers((prev) => {
      const cur = prev[qIdx];
      if (!cur || cur.liveExplain === liveExplain) return prev;
      return { ...prev, [qIdx]: { ...cur, liveExplain } };
    });
  }, [liveExplain, chosen, qIdx]);

  function restoreAnswer(idx: number) {
    autoAdvanceRef.current = false;
    const saved = answers[idx];
    if (!saved) {
      resetQuestionState();
      return;
    }
    setChosen(saved.chosen);
    setWrongThenReveal(saved.wrongThenReveal);
    setLiveExplain(saved.liveExplain);
    setExplainPending(!saved.liveExplain);
  }

  function resetQuestionState() {
    setChosen(null);
    setWrongThenReveal(null);
    setLiveExplain(null);
    setExplainPending(false);
  }

  function finishOrAdvance() {
    autoAdvanceRef.current = false;
    const asked = qIdx + 1;
    if (answers[asked]) {
      setQIdx(asked);
      restoreAnswer(asked);
      return;
    }
    if (quizHasFollowUp(questionSet.length, qIdx)) {
      setQIdx(asked);
      resetQuestionState();
      return;
    }
    if (finishedRef.current) return;
    finishedRef.current = true;
    setSessionPassed(true);
    if (moduleId?.trim() && questionSet.length > 0) {
      const hits = Object.values(answers).filter((row) => row.wrongThenReveal == null).length;
      const percent = Math.round((hits / questionSet.length) * 100);
      void submitQuizSessionScore(moduleId, percent, screen.id).catch(() => undefined);
    }
    onComplete(true);
  }

  const finishOrAdvanceRef = useRef(finishOrAdvance);
  finishOrAdvanceRef.current = finishOrAdvance;

  useEffect(() => {
    if (!autoAdvanceRef.current || !answered) return;
    if (explainPending && !liveExplain) return;
    const delay = answeredCorrect ? 700 : 2200;
    const t = window.setTimeout(() => finishOrAdvanceRef.current(), delay);
    return () => window.clearTimeout(t);
  }, [answered, answeredCorrect, explainPending, liveExplain, qIdx]);

  useEffect(() => {
    if (finishedRef.current) onAnswered?.();
  }, [answeredCorrect, qIdx, onAnswered, questionSet.length]);

  useEffect(() => {
    if (!onRegisterTutorNav) return undefined;
    const canBack = qIdx > 0;
    if (!canBack) {
      onRegisterTutorNav(null);
      return undefined;
    }
    onRegisterTutorNav({
      continueLabel: undefined,
      onContinue: () => (sessionPassed ? "done" : "consumed"),
      onBack: () => {
        autoAdvanceRef.current = false;
        const idx = qIdxRef.current;
        if (idx <= 0) return "done";
        const prev = idx - 1;
        setQIdx(prev);
        const saved = answers[prev];
        if (saved) {
          setChosen(saved.chosen);
          setWrongThenReveal(saved.wrongThenReveal);
          setLiveExplain(saved.liveExplain);
          setExplainPending(false);
        }
        return "consumed";
      },
    });
    return () => onRegisterTutorNav(null);
  }, [
    answered,
    answeredCorrect,
    qIdx,
    missed,
    answers,
    chosen,
    wrongThenReveal,
    questionSet.length,
    sessionPassed,
    onRegisterTutorNav,
  ]);

  function pick(idx: number) {
    if (reviewLocked || answered) return;
    const isCorrect = Boolean(options[idx].correct);
    autoAdvanceRef.current = true;
    setLiveExplain(null);
    setExplainPending(true);
    setChosen(idx);
    setAnswers((prev) => ({
      ...prev,
      [qIdx]: {
        chosen: idx,
        wrongThenReveal: isCorrect ? null : idx,
        liveExplain: null,
      },
    }));
    if (!isCorrect) {
      setWrongThenReveal(idx);
      onWrong?.();
    } else {
      onCorrect?.();
    }
    if (isDynamic && moduleId?.trim()) {
      void submitPersonalizedQuiz(moduleId, screen.id, idx).catch(() => undefined);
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
      className="mx-auto flex w-full max-w-[var(--lesson-content-max,640px)] flex-1 flex-col items-center overflow-y-auto px-6 pb-[100px] pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24"
      style={{ fontFamily: "var(--font-app)" }}
    >
      {questionSet.length > 1 ? (
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
          Question {Math.min(qIdx + 1, questionSet.length)} of {questionSet.length}
        </p>
      ) : null}

      <h2 className="mb-8 max-w-[34rem] text-center text-[1.25rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.4rem]">
        {question}
      </h2>

      <div className="flex w-full flex-col gap-3">
        {options.map((opt: OptionItem, idx: number) => {
          const isChosen = chosen === idx;
          const isCorrectOption = Boolean(opt.correct);
          const isCorrect = Boolean(isChosen && isCorrectOption);
          const isWrong = Boolean(!answeredCorrect && wrongThenReveal === idx);

          return (
            <Option
              key={`${qIdx}-${idx}`}
              letter={String.fromCharCode(65 + idx)}
              text={opt.text}
              isCorrect={isCorrect}
              isWrong={isWrong}
              isOff={Boolean(answeredCorrect && !isCorrect)}
              disabled={answered || reviewLocked}
              onClick={() => pick(idx)}
            />
          );
        })}
      </div>

      {answered ? (
        <QuizFeedback
          tone={answeredCorrect ? "correct" : "wrong"}
          body={liveExplain || ""}
          pending={explainPending && !liveExplain}
        />
      ) : null}
    </motion.div>
  );
}

function QuizFeedback({
  tone,
  body,
  pending,
}: {
  tone: "correct" | "wrong";
  body: string;
  pending?: boolean;
}) {
  const text = body.trim();
  if (!text && !pending) return null;
  const isCorrect = tone === "correct";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={cn(
        "mt-8 w-full max-w-[34rem] rounded-2xl border text-left",
        isCorrect
          ? "border-[color:var(--gb)] bg-[color:var(--gt)]"
          : "border-[color:color-mix(in_oklab,var(--r)_32%,var(--line2))] bg-[color:var(--rt)]",
      )}
      role="status"
      aria-live="polite"
    >
      <div className="px-5 py-4 sm:px-6 sm:py-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
              isCorrect
                ? "bg-[color:var(--gt)] text-[color:var(--g)] ring-1 ring-[color:var(--gb)]"
                : "bg-[color:var(--rt)] text-[color:var(--r)] ring-1 ring-[color:color-mix(in_oklab,var(--r)_28%,transparent)]",
            )}
          >
            {isCorrect ? (
              <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            ) : (
              <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-sn-xs font-semibold uppercase tracking-[0.14em]",
                isCorrect ? "text-[color:var(--g)]" : "text-[color:var(--r)]",
              )}
            >
              {isCorrect ? "Why it's correct" : "Why that's wrong"}
            </p>
            <p className="mt-1.5 break-words text-[0.95rem] leading-relaxed text-[color:var(--t1)]">
              {text
                ? text
                : isCorrect
                  ? "Let's see why this is the right move."
                  : "Let's see why that misses."}
            </p>
            <p className="mt-2 text-sn-xs text-[color:var(--t3)]">Hatch Coach</p>
          </div>
        </div>
      </div>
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
          "border-[color:var(--gb)] bg-[color:var(--gt)]",
        isWrong &&
          "border-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))] bg-[color:var(--rt)]",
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
          isCorrect && "bg-[color:var(--g)] text-white",
          isWrong && "bg-[color:var(--r)] text-white",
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
