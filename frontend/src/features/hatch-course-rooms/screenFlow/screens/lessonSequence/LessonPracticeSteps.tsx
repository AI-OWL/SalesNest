"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Lightbulb, Loader2, MessageSquareText, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  LessonCheckQuestion,
  LessonCheckStep,
  LessonGuidedPracticeStep,
  LessonOpenPracticeStep,
} from "../../screenFlowTypes";
import type { LessonStepAnswer, LessonStepAttemptResult } from "@/features/hatch-learning/api";
import { LessonVoicePractice } from "./LessonVoicePractice";

export type SubmitAttempt = (args: {
  stepId: string;
  questionId?: string | null;
  answer?: LessonStepAnswer | null;
  responseText?: string;
  variant?: { scenario: string; prompt: string; criteria: string[]; exemplar: string };
}) => Promise<LessonStepAttemptResult | null>;

export interface QuestionOutcome {
  correct: boolean;
  keyPointId?: string;
}

/** Original + up to two fresh versions; after that the step unlocks and is flagged for review. */
export const MAX_TRIES = 3;

export interface RetryControl {
  /** 1 = original item, 2+ = a generated (or reshuffled) version. */
  tries: number;
  canRetry: boolean;
  exhausted: boolean;
  loading: boolean;
  /** null on the original; false when generation failed and options were reshuffled. */
  fresh: boolean | null;
  onRetry: () => void;
}

const GUIDED_LABEL: Record<LessonGuidedPracticeStep["format"], string> = {
  best_response: "Pick the best response",
  diagnose: "Diagnose the situation",
  next_step: "Choose the next step",
};

const OPEN_LABEL: Record<LessonOpenPracticeStep["format"], string> = {
  scenario_response: "Respond to the scenario",
  free_response: "Explain it in your own words",
  roleplay: "Say it to the buyer",
};

export function StepEyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
      {children}
    </p>
  );
}

export function ScenarioCard({ text, label = "Scenario" }: { text?: string; label?: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="mb-6 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="mb-2 flex items-center gap-2 text-xs font-medium text-[color:var(--t3)]">
        <MessageSquareText className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
        {label}
      </p>
      <p className="text-[0.98rem] leading-relaxed text-[color:var(--t1)]">{text}</p>
    </div>
  );
}

function VersionTag({ retry }: { retry?: RetryControl | null }) {
  if (!retry || retry.tries <= 1) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[color:var(--bt)] px-2 py-0.5 text-[0.7rem] font-semibold normal-case tracking-normal text-[color:var(--blue)]">
      <RotateCcw className="h-3 w-3" aria-hidden />
      {retry.fresh === false ? "Reshuffled" : "New angle"} · try {retry.tries} of {MAX_TRIES}
    </span>
  );
}

export function FeedbackPanel({
  tone,
  title,
  body,
  children,
}: {
  tone: "correct" | "wrong" | "neutral";
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      role="status"
      aria-live="polite"
      className={cn(
        "mt-6 w-full rounded-2xl border px-5 py-4 text-left",
        tone === "correct" && "border-[color:var(--gb)] bg-[color:var(--gt)]",
        tone === "wrong" &&
          "border-[color:color-mix(in_oklab,var(--r)_32%,var(--line2))] bg-[color:var(--rt)]",
        tone === "neutral" && "border-[color:var(--line2)] bg-[color:var(--s2)]",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            tone === "correct" && "text-[color:var(--g)] ring-1 ring-[color:var(--gb)]",
            tone === "wrong" && "text-[color:var(--r)] ring-1 ring-[color:var(--r)]/30",
            tone === "neutral" && "text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]",
          )}
          aria-hidden
        >
          {tone === "correct" ? (
            <Check className="h-4 w-4" strokeWidth={2.5} />
          ) : tone === "wrong" ? (
            <X className="h-4 w-4" strokeWidth={2.5} />
          ) : (
            <Lightbulb className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[color:var(--t1)]">{title}</p>
          {body ? <p className="mt-1 text-sm leading-relaxed text-[color:var(--t2)]">{body}</p> : null}
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/** Shown under a miss: ask for a new version, or note that it goes to review. */
function RetryBar({ retry, noun = "question" }: { retry?: RetryControl | null; noun?: string }) {
  if (!retry) return null;
  if (retry.exhausted) {
    return (
      <p className="mt-3 text-sm text-[color:var(--t2)]">
        No worries. This one goes into your review so you see it again later.
      </p>
    );
  }
  if (!retry.canRetry) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-3">
      <p className="text-sm text-[color:var(--t2)]">Get one right to move on.</p>
      <button
        type="button"
        onClick={retry.onRetry}
        disabled={retry.loading}
        className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--blue)] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
      >
        {retry.loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <RotateCcw className="h-4 w-4" aria-hidden />
        )}
        {retry.loading ? "Writing a new one…" : `Try a new ${noun}`}
      </button>
    </div>
  );
}

function ChoiceButton({
  letter,
  text,
  state,
  disabled,
  onClick,
}: {
  letter: string;
  text: string;
  state: "idle" | "correct" | "wrong" | "dim";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "group flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[0.95rem] leading-snug transition-all",
        "border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]",
        !disabled && "hover:-translate-y-px hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)]/50",
        state === "correct" && "border-[color:var(--gb)] bg-[color:var(--gt)]",
        state === "wrong" && "border-[color:var(--r)]/40 bg-[color:var(--rt)]",
        state === "dim" && "opacity-60",
        disabled && "cursor-default",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] text-xs font-semibold text-[color:var(--t2)] transition-colors",
          !disabled && "group-hover:border-[color:var(--blue)] group-hover:text-[color:var(--blue)]",
        )}
      >
        {letter}
      </span>
      <span className="min-w-0 flex-1">{text}</span>
    </button>
  );
}

/** Deterministic shuffle so options never sit in the order they were written (and never move on re-render). */
function seededOrder<T>(items: readonly T[], seed: string): T[] {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = (h * 1103515245 + 12345) | 0;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.length > 1 && out.every((v, i) => v === items[i])) out.push(out.shift() as T);
  return out;
}

// ---------------------------------------------------------------------------
// Guided practice: choices + hint + immediate feedback
// ---------------------------------------------------------------------------

export function GuidedPracticeStepView({
  step,
  answeredChoiceId,
  onAnswered,
  submitAttempt,
  record,
  retry,
}: {
  /** The current version (original or a generated variant). */
  step: LessonGuidedPracticeStep;
  answeredChoiceId: string | null;
  onAnswered: (choiceId: string, outcome: QuestionOutcome) => void;
  submitAttempt: SubmitAttempt;
  /** Only the original is graded server-side; variants are scored locally. */
  record: boolean;
  retry?: RetryControl | null;
}) {
  const [hintOpen, setHintOpen] = useState(false);
  const [serverNote, setServerNote] = useState<string | null>(null);
  const choices = useMemo(() => seededOrder(step.choices, step.id), [step]);
  const chosen = step.choices.find((c) => c.id === answeredChoiceId) ?? null;
  const correctChoice = step.choices.find((c) => c.correct) ?? null;
  const reveal = Boolean(chosen?.correct) || Boolean(retry?.exhausted) || !retry;

  function pick(choiceId: string) {
    if (answeredChoiceId) return;
    const choice = step.choices.find((c) => c.id === choiceId);
    const correct = Boolean(choice?.correct);
    onAnswered(choiceId, { correct, keyPointId: step.keyPointId });
    if (!record) return;
    void submitAttempt({ stepId: step.id, answer: choiceId }).then((res) => {
      if (res && res.correct !== correct) setServerNote(res.explanation || null);
    });
  }

  return (
    <div className="w-full">
      <StepEyebrow>
        Apply · {GUIDED_LABEL[step.format] ?? "Practice"}
        <VersionTag retry={retry} />
      </StepEyebrow>
      <ScenarioCard text={step.scenario} />
      <h2 className="mb-5 text-[1.2rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
        {step.prompt}
      </h2>
      <div className="flex w-full flex-col gap-2.5">
        {choices.map((c, i) => {
          const state = !chosen
            ? "idle"
            : c.id === chosen.id
              ? c.correct
                ? "correct"
                : "wrong"
              : c.correct && reveal
                ? "correct"
                : "dim";
          return (
            <ChoiceButton
              key={c.id}
              letter={String.fromCharCode(65 + i)}
              text={c.text}
              state={state}
              disabled={Boolean(chosen)}
              onClick={() => pick(c.id)}
            />
          );
        })}
      </div>
      {!chosen && step.hint ? (
        <div className="mt-4">
          {hintOpen ? (
            <p className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--a)]" aria-hidden />
              {step.hint}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setHintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md px-1 text-sm font-medium text-[color:var(--blue)] hover:underline"
            >
              <Lightbulb className="h-4 w-4" aria-hidden />
              Show a hint
            </button>
          )}
        </div>
      ) : null}
      {chosen ? (
        <FeedbackPanel
          tone={chosen.correct ? "correct" : "wrong"}
          title={chosen.correct ? "That's the one." : "Not quite."}
          body={serverNote ?? chosen.feedback}
        >
          {reveal && !chosen.correct && correctChoice ? (
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">Stronger: </span>
              {correctChoice.text}
            </p>
          ) : null}
          {reveal && step.explanation ? (
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">{step.explanation}</p>
          ) : null}
          {!chosen.correct ? <RetryBar retry={retry} noun="scenario" /> : null}
        </FeedbackPanel>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Open practice: free text graded against criteria
// ---------------------------------------------------------------------------

export function OpenPracticeStepView({
  stepId,
  step,
  isVariant,
  result,
  onGraded,
  submitAttempt,
  gradingAvailable,
  retry,
  moduleId,
  blockId,
  preview = false,
}: {
  /** Stored step id (attempts are recorded against the original step). */
  stepId: string;
  step: LessonOpenPracticeStep;
  isVariant: boolean;
  result: LessonStepAttemptResult | null;
  onGraded: (result: LessonStepAttemptResult) => void;
  submitAttempt: SubmitAttempt;
  /** False in admin preview: show the model answer without calling the grader. */
  gradingAvailable: boolean;
  retry?: RetryControl | null;
  moduleId?: string;
  blockId?: string;
  preview?: boolean;
}) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  async function submit() {
    if (submitting || words < 5) return;
    setError(null);
    if (!gradingAvailable) {
      onGraded({
        step_type: "open_practice",
        correct: null,
        score: null,
        explanation: "",
        feedback: "Preview mode: learners get graded feedback here.",
        tip: "",
        exemplar: step.exemplar,
        criteria_met: [],
        key_point_id: step.keyPointId ?? "",
        recorded: false,
      });
      return;
    }
    setSubmitting(true);
    const res = await submitAttempt({
      stepId,
      responseText: text.trim(),
      variant: isVariant
        ? {
            scenario: step.scenario ?? "",
            prompt: step.prompt,
            criteria: step.criteria,
            exemplar: step.exemplar,
          }
        : undefined,
    });
    setSubmitting(false);
    if (!res) {
      setError("We couldn't grade that just now. Try again in a moment.");
      return;
    }
    onGraded(res);
  }

  const passed = result?.correct === true;
  const failed = result?.correct === false;
  const showModel = !failed || Boolean(retry?.exhausted) || !retry;

  return (
    <div className="w-full">
      <StepEyebrow>
        Practice · {OPEN_LABEL[step.format] ?? "Practice"}
        <VersionTag retry={retry} />
      </StepEyebrow>
      {step.format === "roleplay" && moduleId && blockId ? (
        <LessonVoicePractice
          moduleId={moduleId}
          blockId={blockId}
          step={step}
          preview={preview || !gradingAvailable}
          onTranscript={(spoken) => setText(spoken)}
        />
      ) : (
        <ScenarioCard text={step.scenario} />
      )}
      <h2 className="mb-4 text-[1.2rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
        {step.prompt}
      </h2>
      {step.criteria.length > 0 ? (
        <div className="mb-4 rounded-xl bg-[color:var(--s3)]/60 px-4 py-3">
          <p className="mb-1.5 text-xs font-medium text-[color:var(--t3)]">A strong answer will</p>
          <ul className="space-y-1">
            {step.criteria.map((c) => {
              const met = result?.criteria_met?.includes(c);
              return (
                <li key={c} className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                  {met ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[color:var(--g)]" aria-hidden />
                  ) : (
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[color:var(--t3)]" aria-hidden />
                  )}
                  <span>
                    {c}
                    {met ? <span className="sr-only"> (met)</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={submitting || passed}
        rows={5}
        maxLength={4000}
        placeholder={step.format === "roleplay" ? "Your spoken answer appears here, or type what you said…" : "Write your answer…"}
        aria-label="Your answer"
        className="w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 text-[0.95rem] leading-relaxed text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:outline-none focus:ring-2 focus:ring-[color:var(--bt)] disabled:opacity-70"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs tabular-nums text-[color:var(--t3)]">
          {words < 5 ? "Write at least a sentence" : `${words} words`}
        </span>
        {!passed ? (
          <button
            type="button"
            onClick={submit}
            disabled={submitting || words < 5}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              failed
                ? "border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                : "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]",
            )}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {failed ? "Resubmit" : "Get feedback"}
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-[color:var(--r)]">{error}</p> : null}
      {result ? (
        <FeedbackPanel
          tone={passed ? "correct" : failed ? "wrong" : "neutral"}
          title={
            passed
              ? `Nice work${result.score != null ? ` · ${result.score}/100` : ""}`
              : failed
                ? `Keep going${result.score != null ? ` · ${result.score}/100` : ""}`
                : "Model answer"
          }
          body={result.feedback}
        >
          {result.tip ? (
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">Try: </span>
              {result.tip}
            </p>
          ) : null}
          {showModel && (result.exemplar || step.exemplar) ? (
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">A strong answer: </span>
              {result.exemplar || step.exemplar}
            </p>
          ) : null}
          {failed ? <RetryBar retry={retry} noun="scenario" /> : null}
        </FeedbackPanel>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Check: mcq / true_false / ranking, each with immediate feedback
// ---------------------------------------------------------------------------

function RankingInput({
  question,
  locked,
  onSubmit,
}: {
  question: Extract<LessonCheckQuestion, { kind: "ranking" }>;
  locked: boolean;
  onSubmit: (order: string[]) => void;
}) {
  const initial = useMemo(() => seededOrder(question.items, question.id), [question]);
  const [order, setOrder] = useState(initial);

  function move(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrder(next);
  }

  return (
    <div className="w-full">
      <ol className="flex flex-col gap-2">
        {order.map((item, idx) => (
          <li
            key={item}
            className="flex items-center gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2.5 text-[0.95rem] text-[color:var(--t1)]"
          >
            <span className="w-5 text-sm tabular-nums text-[color:var(--t3)]">{idx + 1}</span>
            <span className="min-w-0 flex-1">{item}</span>
            {!locked ? (
              <span className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move "${item}" up`}
                  className="rounded-md p-1 text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === order.length - 1}
                  aria-label={`Move "${item}" down`}
                  className="rounded-md p-1 text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {!locked ? (
        <button
          type="button"
          onClick={() => onSubmit(order)}
          className="mt-3 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white hover:bg-[color:var(--blue-h)]"
        >
          Check order
        </button>
      ) : null}
    </div>
  );
}

export function gradeLocally(q: LessonCheckQuestion, answer: LessonStepAnswer): boolean {
  if (q.kind === "mcq") return answer === q.correctIndex;
  if (q.kind === "true_false") return answer === q.correct;
  return Array.isArray(answer) && answer.join("\u0000") === q.items.join("\u0000");
}

export interface CheckRound {
  /** Current version of the question (original or variant). */
  item: LessonCheckQuestion;
  answer?: LessonStepAnswer;
  correct?: boolean;
  resolved: boolean;
  retry: RetryControl;
}

function CheckQuestion({
  index,
  round,
  onAnswer,
}: {
  index: number;
  round: CheckRound;
  onAnswer: (value: LessonStepAnswer) => void;
}) {
  const { item: q, answer, correct, retry } = round;
  const answered = correct !== undefined;
  const reveal = correct === true || retry.exhausted;
  const mcqOrder = useMemo(
    () => (q.kind === "mcq" ? seededOrder(q.options.map((_, i) => i), q.id) : []),
    [q],
  );

  return (
    <section
      aria-label={`Question ${index + 1}`}
      className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5"
    >
      <h3 className="mb-4 flex items-start text-[1.02rem] font-semibold leading-snug text-[color:var(--t1)]">
        <span className="mr-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-xs tabular-nums text-[color:var(--t2)]">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          {q.prompt}
          <VersionTag retry={retry} />
        </span>
      </h3>
      {q.kind === "mcq" ? (
        <div className="flex flex-col gap-2">
          {mcqOrder.map((oi, pos) => (
            <ChoiceButton
              key={`${q.id}-${oi}`}
              letter={String.fromCharCode(65 + pos)}
              text={q.options[oi]}
              state={
                !answered
                  ? "idle"
                  : oi === answer
                    ? correct
                      ? "correct"
                      : "wrong"
                    : oi === q.correctIndex && reveal
                      ? "correct"
                      : "dim"
              }
              disabled={answered}
              onClick={() => onAnswer(oi)}
            />
          ))}
        </div>
      ) : q.kind === "true_false" ? (
        <div className="grid grid-cols-2 gap-2">
          {[true, false].map((v) => (
            <ChoiceButton
              key={String(v)}
              letter={v ? "T" : "F"}
              text={v ? "True" : "False"}
              state={
                !answered
                  ? "idle"
                  : v === answer
                    ? correct
                      ? "correct"
                      : "wrong"
                    : v === q.correct && reveal
                      ? "correct"
                      : "dim"
              }
              disabled={answered}
              onClick={() => onAnswer(v)}
            />
          ))}
        </div>
      ) : (
        <RankingInput key={q.id} question={q} locked={answered} onSubmit={(order) => onAnswer(order)} />
      )}
      {answered ? (
        <FeedbackPanel
          tone={correct ? "correct" : "wrong"}
          title={correct ? "Correct." : "Not quite."}
          body={reveal ? q.explanation : "Look again at what the lesson said about this."}
        >
          {reveal && !correct && q.kind === "ranking" ? (
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">Correct order: </span>
              {q.items.join(" → ")}
            </p>
          ) : null}
          {!correct ? <RetryBar retry={retry} /> : null}
        </FeedbackPanel>
      ) : null}
    </section>
  );
}

export function CheckStepView({
  step,
  roundFor,
  onAnswer,
}: {
  step: LessonCheckStep;
  roundFor: (q: LessonCheckQuestion) => CheckRound;
  onAnswer: (q: LessonCheckQuestion, round: CheckRound, value: LessonStepAnswer) => void;
}) {
  const questions = step.questions ?? [];
  const rounds = questions.map((q) => roundFor(q));
  const resolvedCount = rounds.filter((r) => r.resolved).length;

  return (
    <div className="w-full">
      <StepEyebrow>
        Recall · without looking back · {resolvedCount} of {questions.length} done
      </StepEyebrow>
      <div className="flex flex-col gap-4">
        {questions.map((q, qi) => (
          <CheckQuestion
            key={rounds[qi].item.id}
            index={qi}
            round={rounds[qi]}
            onAnswer={(value) => onAnswer(q, rounds[qi], value)}
          />
        ))}
      </div>
    </div>
  );
}
