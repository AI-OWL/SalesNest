"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Lightbulb, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  LessonCheckQuestion,
  LessonCheckStep,
  LessonGuidedPracticeStep,
  LessonOpenPracticeStep,
} from "../../screenFlowTypes";
import type { LessonStepAnswer, LessonStepAttemptResult } from "@/features/hatch-learning/api";

export type SubmitAttempt = (args: {
  stepId: string;
  questionId?: string | null;
  answer?: LessonStepAnswer | null;
  responseText?: string;
}) => Promise<LessonStepAttemptResult | null>;

export interface QuestionOutcome {
  correct: boolean;
  keyPointId?: string;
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

export function ScenarioCard({ text }: { text?: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="mb-6 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4 text-[0.95rem] leading-relaxed text-[color:var(--t2)]">
      {text}
    </div>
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
        "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[0.95rem] leading-snug transition-colors",
        "border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]",
        !disabled && "hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)]/50",
        state === "correct" && "border-[color:var(--gb)] bg-[color:var(--gt)]",
        state === "wrong" && "border-[color:var(--r)]/40 bg-[color:var(--rt)]",
        state === "dim" && "opacity-60",
        disabled && "cursor-default",
      )}
    >
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] text-xs font-semibold text-[color:var(--t2)]">
        {letter}
      </span>
      <span className="min-w-0 flex-1">{text}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Guided practice: choices + hint + immediate feedback
// ---------------------------------------------------------------------------

export function GuidedPracticeStepView({
  step,
  answeredChoiceId,
  onAnswered,
  submitAttempt,
}: {
  step: LessonGuidedPracticeStep;
  answeredChoiceId: string | null;
  onAnswered: (choiceId: string, outcome: QuestionOutcome) => void;
  submitAttempt: SubmitAttempt;
}) {
  const [hintOpen, setHintOpen] = useState(false);
  const [serverNote, setServerNote] = useState<string | null>(null);
  const chosen = step.choices.find((c) => c.id === answeredChoiceId) ?? null;
  const correctChoice = step.choices.find((c) => c.correct) ?? null;

  function pick(choiceId: string) {
    if (answeredChoiceId) return;
    const choice = step.choices.find((c) => c.id === choiceId);
    const correct = Boolean(choice?.correct);
    onAnswered(choiceId, { correct, keyPointId: step.keyPointId });
    void submitAttempt({ stepId: step.id, answer: choiceId }).then((res) => {
      if (res && res.correct !== correct) setServerNote(res.explanation || null);
    });
  }

  return (
    <div className="w-full">
      <StepEyebrow>Guided practice · {GUIDED_LABEL[step.format] ?? "Practice"}</StepEyebrow>
      <ScenarioCard text={step.scenario} />
      <h2 className="mb-5 text-[1.2rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
        {step.prompt}
      </h2>
      <div className="flex w-full flex-col gap-2.5">
        {step.choices.map((c, i) => {
          const state = !chosen
            ? "idle"
            : c.id === chosen.id
              ? c.correct
                ? "correct"
                : "wrong"
              : c.correct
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
          {!chosen.correct && correctChoice ? (
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">Stronger: </span>
              {correctChoice.text}
            </p>
          ) : null}
          {step.explanation ? (
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">{step.explanation}</p>
          ) : null}
        </FeedbackPanel>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Open practice: free text graded against criteria
// ---------------------------------------------------------------------------

export function OpenPracticeStepView({
  step,
  result,
  onGraded,
  submitAttempt,
  gradingAvailable,
}: {
  step: LessonOpenPracticeStep;
  result: LessonStepAttemptResult | null;
  onGraded: (result: LessonStepAttemptResult) => void;
  submitAttempt: SubmitAttempt;
  /** False in admin preview: show the model answer without calling the grader. */
  gradingAvailable: boolean;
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
    const res = await submitAttempt({ stepId: step.id, responseText: text.trim() });
    setSubmitting(false);
    if (!res) {
      setError("We couldn't grade that just now. Try again in a moment.");
      return;
    }
    onGraded(res);
  }

  const passed = result?.correct === true;
  const canRetry = result != null && result.correct === false;

  return (
    <div className="w-full">
      <StepEyebrow>Your turn · {OPEN_LABEL[step.format] ?? "Practice"}</StepEyebrow>
      <ScenarioCard text={step.scenario} />
      <h2 className="mb-4 text-[1.2rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
        {step.prompt}
      </h2>
      {step.criteria.length > 0 ? (
        <div className="mb-4">
          <p className="mb-1.5 text-xs font-medium text-[color:var(--t3)]">A strong answer will</p>
          <ul className="space-y-1">
            {step.criteria.map((c) => {
              const met = result?.criteria_met?.includes(c);
              return (
                <li key={c} className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      met ? "bg-[color:var(--g)]" : "bg-[color:var(--t3)]",
                    )}
                    aria-hidden
                  />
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
        placeholder={step.format === "roleplay" ? "Write exactly what you'd say…" : "Write your answer…"}
        aria-label="Your answer"
        className="w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 text-[0.95rem] leading-relaxed text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:outline-none disabled:opacity-70"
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
            className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {canRetry ? "Try again" : "Get feedback"}
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-[color:var(--r)]">{error}</p> : null}
      {result ? (
        <FeedbackPanel
          tone={result.correct === true ? "correct" : result.correct === false ? "wrong" : "neutral"}
          title={
            result.correct === true
              ? `Nice work${result.score != null ? ` · ${result.score}/100` : ""}`
              : result.correct === false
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
          {result.exemplar || step.exemplar ? (
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">A strong answer: </span>
              {result.exemplar || step.exemplar}
            </p>
          ) : null}
        </FeedbackPanel>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Check: mcq / true_false / ranking, each with immediate feedback
// ---------------------------------------------------------------------------

function seededOrder(items: string[], seed: string): string[] {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = (h * 1103515245 + 12345) | 0;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.length > 1 && out.every((v, i) => v === items[i])) out.push(out.shift() as string);
  return out;
}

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

function gradeLocally(q: LessonCheckQuestion, answer: LessonStepAnswer): boolean {
  if (q.kind === "mcq") return answer === q.correctIndex;
  if (q.kind === "true_false") return answer === q.correct;
  return Array.isArray(answer) && answer.join("\u0000") === q.items.join("\u0000");
}

export function CheckStepView({
  step,
  outcomes,
  onAnswered,
  submitAttempt,
}: {
  step: LessonCheckStep;
  outcomes: Record<string, QuestionOutcome & { answer: LessonStepAnswer }>;
  onAnswered: (questionId: string, outcome: QuestionOutcome & { answer: LessonStepAnswer }) => void;
  submitAttempt: SubmitAttempt;
}) {
  const answeredCount = step.questions.filter((q) => outcomes[q.id]).length;

  function answer(q: LessonCheckQuestion, value: LessonStepAnswer) {
    if (outcomes[q.id]) return;
    const correct = gradeLocally(q, value);
    onAnswered(q.id, { correct, keyPointId: q.keyPointId, answer: value });
    void submitAttempt({ stepId: step.id, questionId: q.id, answer: value });
  }

  return (
    <div className="w-full">
      <StepEyebrow>
        Check · {answeredCount} of {step.questions.length} answered
      </StepEyebrow>
      <div className="flex flex-col gap-8">
        {step.questions.map((q, qi) => {
          const out = outcomes[q.id];
          return (
            <section key={q.id} aria-label={`Question ${qi + 1}`}>
              <h3 className="mb-3 text-[1.05rem] font-semibold leading-snug text-[color:var(--t1)]">
                <span className="mr-2 tabular-nums text-[color:var(--t3)]">{qi + 1}.</span>
                {q.prompt}
              </h3>
              {q.kind === "mcq" ? (
                <div className="flex flex-col gap-2">
                  {q.options.map((opt, oi) => (
                    <ChoiceButton
                      key={`${q.id}-${oi}`}
                      letter={String.fromCharCode(65 + oi)}
                      text={opt}
                      state={
                        !out
                          ? "idle"
                          : oi === q.correctIndex
                            ? "correct"
                            : oi === out.answer
                              ? "wrong"
                              : "dim"
                      }
                      disabled={Boolean(out)}
                      onClick={() => answer(q, oi)}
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
                        !out ? "idle" : v === q.correct ? "correct" : v === out.answer ? "wrong" : "dim"
                      }
                      disabled={Boolean(out)}
                      onClick={() => answer(q, v)}
                    />
                  ))}
                </div>
              ) : (
                <RankingInput question={q} locked={Boolean(out)} onSubmit={(order) => answer(q, order)} />
              )}
              {out ? (
                <FeedbackPanel
                  tone={out.correct ? "correct" : "wrong"}
                  title={out.correct ? "Correct." : "Not quite."}
                  body={q.explanation}
                >
                  {!out.correct && q.kind === "ranking" ? (
                    <p className="mt-2 text-sm text-[color:var(--t2)]">
                      <span className="font-medium text-[color:var(--t1)]">Correct order: </span>
                      {q.items.join(" → ")}
                    </p>
                  ) : null}
                </FeedbackPanel>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
