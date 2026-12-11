"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  fetchLessonPerformance,
  submitLessonStepAttempt,
  type LessonKeyPointPerformance,
  type LessonStepAnswer,
  type LessonStepAttemptResult,
} from "@/features/hatch-learning/api";
import type {
  LessonFooterNavHandlers,
  LessonSequenceScreen as LessonSequenceScreenType,
  LessonStep,
} from "../../screenFlowTypes";
import {
  CheckStepView,
  GuidedPracticeStepView,
  OpenPracticeStepView,
  ScenarioCard,
  StepEyebrow,
  type QuestionOutcome,
  type SubmitAttempt,
} from "./LessonPracticeSteps";

const STEP_LABEL: Record<LessonStep["type"], string> = {
  context: "Situation",
  core_knowledge: "Learn",
  why_it_matters: "Why it matters",
  guided_practice: "Guided practice",
  open_practice: "Your turn",
  check: "Check",
};

export interface LessonSequenceScreenProps {
  screen: LessonSequenceScreenType;
  moduleId?: string;
  onStepComplete: () => void;
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void;
  /** Admin preview: no attempts recorded, open practice shows the model answer. */
  preview?: boolean;
}

type CheckOutcome = QuestionOutcome & { answer: LessonStepAnswer };

/**
 * One lesson rendered as an ordered sequence: context → core knowledge → why it
 * matters → guided practice → open practice → check. Footer Continue walks the
 * steps and stays locked on practice steps until they are answered.
 */
export function LessonSequenceScreen({
  screen,
  moduleId,
  onStepComplete,
  onRegisterTutorNav,
  preview = false,
}: LessonSequenceScreenProps) {
  const reduce = useReducedMotion();
  const payload = screen.payload;
  const steps = useMemo(() => (Array.isArray(payload?.steps) ? payload.steps : []), [payload]);
  const keyPointText = useMemo(() => {
    const map = new Map<string, string>();
    for (const kp of payload?.keyPoints ?? []) map.set(kp.id, kp.text);
    return map;
  }, [payload]);

  const [stepIdx, setStepIdx] = useState(0);
  const [guidedChoice, setGuidedChoice] = useState<Record<string, string>>({});
  const [guidedOutcome, setGuidedOutcome] = useState<Record<string, QuestionOutcome>>({});
  const [openResult, setOpenResult] = useState<Record<string, LessonStepAttemptResult>>({});
  const [checkOutcomes, setCheckOutcomes] = useState<Record<string, Record<string, CheckOutcome>>>({});
  const [moduleWeak, setModuleWeak] = useState<LessonKeyPointPerformance[] | null>(null);
  const completedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const canRecord = !preview && Boolean(moduleId?.trim());
  const submitAttempt: SubmitAttempt = useCallback(
    async (args) => {
      if (!canRecord || !moduleId) return null;
      const res = await submitLessonStepAttempt(moduleId, { blockId: screen.id, ...args }).catch(
        () => null,
      );
      return res?.data ?? null;
    },
    [canRecord, moduleId, screen.id],
  );

  const stepDone = useCallback(
    (step: LessonStep | undefined): boolean => {
      if (!step) return false;
      if (step.type === "guided_practice") return Boolean(guidedChoice[step.id]);
      // Any graded attempt unlocks; a failed attempt still shows coaching + model answer.
      if (step.type === "open_practice") return Boolean(openResult[step.id]);
      if (step.type === "check") {
        const outs = checkOutcomes[step.id] ?? {};
        return step.questions.every((q) => outs[q.id]);
      }
      return true;
    },
    [guidedChoice, openResult, checkOutcomes],
  );

  const current = steps[stepIdx];
  const isLast = stepIdx >= steps.length - 1;
  const allDone = steps.length > 0 && steps.every((s) => stepDone(s));

  useEffect(() => {
    if (allDone && !completedRef.current) {
      completedRef.current = true;
      onStepComplete();
    }
  }, [allDone, onStepComplete]);

  useEffect(() => {
    if (!allDone || !canRecord || !moduleId || moduleWeak) return;
    let cancelled = false;
    void fetchLessonPerformance(moduleId)
      .then((res) => {
        if (!cancelled && res.data) setModuleWeak(res.data.weak_areas ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [allDone, canRecord, moduleId, moduleWeak]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [stepIdx]);

  const stepIdxRef = useRef(stepIdx);
  stepIdxRef.current = stepIdx;

  useEffect(() => {
    if (!onRegisterTutorNav) return undefined;
    onRegisterTutorNav({
      continueLabel: isLast ? "Finish lesson" : "Continue",
      pageLabel: `Step ${Math.min(stepIdx + 1, steps.length)} of ${steps.length}`,
      continueDisabled: !stepDone(current),
      onContinue: () => {
        const idx = stepIdxRef.current;
        if (idx < steps.length - 1) {
          setStepIdx(idx + 1);
          return "consumed";
        }
        return "done";
      },
      onBack: () => {
        const idx = stepIdxRef.current;
        if (idx <= 0) return "done";
        setStepIdx(idx - 1);
        return "consumed";
      },
    });
    return () => onRegisterTutorNav(null);
  }, [onRegisterTutorNav, isLast, stepIdx, steps.length, current, stepDone]);

  if (!steps.length) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-24 text-center text-sm text-[color:var(--t2)]">
        This lesson is still being prepared.
      </div>
    );
  }

  const lessonMisses = collectMisses(steps, guidedOutcome, checkOutcomes, openResult);
  const answeredTotal = countAnswered(steps, guidedOutcome, checkOutcomes);

  return (
    <div
      ref={scrollRef}
      className="mx-auto flex w-full max-w-[var(--lesson-content-max,680px)] flex-1 flex-col overflow-y-auto px-6 pb-[110px] pt-10 sm:px-10 sm:pt-14"
      style={{ fontFamily: "var(--font-app)" }}
    >
      {preview ? <AdminQualityNote payload={payload} /> : null}
      <header className="mb-8">
        <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">{payload.title}</p>
        <ol className="flex items-center gap-1.5" aria-label="Lesson progress">
          {steps.map((s, i) => {
            const done = stepDone(s) && i < stepIdx;
            return (
              <li key={s.id} className="flex-1">
                <span className="sr-only">
                  {STEP_LABEL[s.type]} {i === stepIdx ? "(current)" : done ? "(done)" : ""}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "block h-1 rounded-full transition-colors",
                    i < stepIdx || (i === stepIdx && stepDone(s))
                      ? "bg-[color:var(--blue)]"
                      : i === stepIdx
                        ? "bg-[color:color-mix(in_oklab,var(--blue)_40%,var(--s3))]"
                        : "bg-[color:var(--s3)]",
                  )}
                />
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs tabular-nums text-[color:var(--t3)]">
          Step {stepIdx + 1} of {steps.length} · {STEP_LABEL[current.type]}
        </p>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={current.id}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full"
        >
          {current.type === "context" ? (
            <div>
              <StepEyebrow>The situation</StepEyebrow>
              <h2 className="mb-4 text-[1.35rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                {current.title || payload.title}
              </h2>
              <ScenarioCard text={current.scenario} />
              {current.stakes ? (
                <p className="mb-3 text-[0.95rem] leading-relaxed text-[color:var(--t2)]">
                  <span className="font-medium text-[color:var(--t1)]">What's at stake: </span>
                  {current.stakes}
                </p>
              ) : null}
              {current.question ? (
                <p className="text-[0.95rem] font-medium leading-relaxed text-[color:var(--t1)]">
                  {current.question}
                </p>
              ) : null}
            </div>
          ) : current.type === "core_knowledge" ? (
            <div>
              <StepEyebrow>What you need to know</StepEyebrow>
              <p className="mb-6 text-[1.1rem] font-medium leading-relaxed text-[color:var(--t1)]">
                {current.summary}
              </p>
              <div className="flex flex-col gap-6">
                {current.sections.map((sec) => (
                  <section key={sec.id}>
                    <h3 className="mb-1.5 text-[1rem] font-semibold text-[color:var(--t1)]">
                      {sec.heading}
                    </h3>
                    <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-[color:var(--t2)]">
                      {sec.body}
                    </p>
                  </section>
                ))}
              </div>
              {current.keyFacts.length > 0 ? (
                <div className="mt-8 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                    Key facts
                  </p>
                  <ul className="space-y-2">
                    {current.keyFacts.map((f) => (
                      <li key={f.id} className="flex items-start gap-2 text-sm leading-relaxed text-[color:var(--t1)]">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                        <span>{f.fact}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : current.type === "why_it_matters" ? (
            <div>
              <StepEyebrow>Why it matters</StepEyebrow>
              <p className="text-[1.05rem] leading-relaxed text-[color:var(--t1)]">{current.body}</p>
            </div>
          ) : current.type === "guided_practice" ? (
            <GuidedPracticeStepView
              step={current}
              answeredChoiceId={guidedChoice[current.id] ?? null}
              submitAttempt={submitAttempt}
              onAnswered={(choiceId, outcome) => {
                setGuidedChoice((prev) => ({ ...prev, [current.id]: choiceId }));
                setGuidedOutcome((prev) => ({ ...prev, [current.id]: outcome }));
              }}
            />
          ) : current.type === "open_practice" ? (
            <OpenPracticeStepView
              step={current}
              result={openResult[current.id] ?? null}
              gradingAvailable={canRecord}
              submitAttempt={submitAttempt}
              onGraded={(res) => setOpenResult((prev) => ({ ...prev, [current.id]: res }))}
            />
          ) : (
            <>
              <CheckStepView
                step={current}
                outcomes={checkOutcomes[current.id] ?? {}}
                submitAttempt={submitAttempt}
                onAnswered={(qid, outcome) =>
                  setCheckOutcomes((prev) => ({
                    ...prev,
                    [current.id]: { ...(prev[current.id] ?? {}), [qid]: outcome },
                  }))
                }
              />
              {allDone ? (
                <LessonSummary
                  answered={answeredTotal.answered}
                  correct={answeredTotal.correct}
                  misses={lessonMisses.map((id) => keyPointText.get(id) || "").filter(Boolean)}
                  moduleWeak={moduleWeak}
                />
              ) : null}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function AdminQualityNote({ payload }: { payload: LessonSequenceScreenType["payload"] }) {
  const fallback = payload.quality?.fallbackSteps ?? [];
  const kpTotal = payload.keyPoints?.length ?? 0;
  const grounded = payload.quality?.groundedKeyPoints ?? 0;
  if (!fallback.length && !payload.quality?.factCheckFallback && grounded >= kpTotal) return null;
  const parts: string[] = [];
  if (fallback.length) {
    parts.push(
      `${fallback.map((t) => STEP_LABEL[t as LessonStep["type"]] ?? t).join(", ")} used plain fallback content`,
    );
  }
  if (payload.quality?.factCheckFallback) parts.push("teaching was replaced after a failed fact check");
  if (kpTotal && grounded < kpTotal) {
    parts.push(`${kpTotal - grounded} of ${kpTotal} key points aren't quoted from Company Information`);
  }
  return (
    <p
      role="status"
      className="mb-6 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3 text-sm text-[color:var(--t1)]"
    >
      <span className="font-medium text-[color:var(--a)]">Review this lesson: </span>
      {parts.join("; ")}. Regenerate it or edit the key points.
    </p>
  );
}

function collectMisses(
  steps: LessonStep[],
  guided: Record<string, QuestionOutcome>,
  checks: Record<string, Record<string, CheckOutcome>>,
  open: Record<string, LessonStepAttemptResult>,
): string[] {
  const misses = new Set<string>();
  for (const s of steps) {
    if (s.type === "guided_practice" && guided[s.id]?.correct === false && s.keyPointId) {
      misses.add(s.keyPointId);
    }
    if (s.type === "open_practice" && open[s.id]?.correct === false && s.keyPointId) {
      misses.add(s.keyPointId);
    }
    if (s.type === "check") {
      for (const out of Object.values(checks[s.id] ?? {})) {
        if (!out.correct && out.keyPointId) misses.add(out.keyPointId);
      }
    }
  }
  return [...misses];
}

function countAnswered(
  steps: LessonStep[],
  guided: Record<string, QuestionOutcome>,
  checks: Record<string, Record<string, CheckOutcome>>,
): { answered: number; correct: number } {
  let answered = 0;
  let correct = 0;
  for (const s of steps) {
    if (s.type === "guided_practice" && guided[s.id]) {
      answered += 1;
      if (guided[s.id].correct) correct += 1;
    }
    if (s.type === "check") {
      for (const out of Object.values(checks[s.id] ?? {})) {
        answered += 1;
        if (out.correct) correct += 1;
      }
    }
  }
  return { answered, correct };
}

function LessonSummary({
  answered,
  correct,
  misses,
  moduleWeak,
}: {
  answered: number;
  correct: number;
  misses: string[];
  moduleWeak: LessonKeyPointPerformance[] | null;
}) {
  const otherWeak = (moduleWeak ?? []).filter((w) => w.text && !misses.includes(w.text));
  return (
    <div className="mt-10 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4">
      <div className="flex items-center gap-2">
        <Check className="h-4 w-4 text-[color:var(--g)]" aria-hidden />
        <p className="text-sm font-semibold text-[color:var(--t1)]">Lesson complete</p>
        <span className="ml-auto text-sm tabular-nums text-[color:var(--t2)]">
          {correct}/{answered} right first time
        </span>
      </div>
      {misses.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Review before moving on</p>
          <ul className="space-y-1">
            {misses.map((m) => (
              <li key={m} className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[color:var(--a)]" aria-hidden />
                {m}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-sm text-[color:var(--t2)]">No weak spots in this lesson.</p>
      )}
      {otherWeak.length > 0 ? (
        <div className="mt-3 border-t border-[color:var(--line2)] pt-3">
          <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Still shaky in this module</p>
          <ul className="space-y-1">
            {otherWeak.slice(0, 4).map((w) => (
              <li key={w.key_point_id} className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[color:var(--a)]" aria-hidden />
                <span>
                  {w.text}
                  {w.lesson_title ? (
                    <span className="text-[color:var(--t3)]"> · {w.lesson_title}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
