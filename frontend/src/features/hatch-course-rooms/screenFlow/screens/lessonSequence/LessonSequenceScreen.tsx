"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, Check, ClipboardCheck, Compass, MessageSquareText, Target, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  fetchLessonPerformance,
  fetchLessonStepVariant,
  submitLessonStepAttempt,
  type LessonKeyPointPerformance,
  type LessonStepAnswer,
  type LessonStepAttemptResult,
} from "@/features/hatch-learning/api";
import type {
  LessonCheckQuestion,
  LessonFooterNavHandlers,
  LessonGuidedPracticeStep,
  LessonOpenPracticeStep,
  LessonSequenceScreen as LessonSequenceScreenType,
  LessonStep,
} from "../../screenFlowTypes";
import {
  CheckStepView,
  GuidedPracticeStepView,
  MAX_TRIES,
  OpenPracticeStepView,
  gradeLocally,
  type CheckRound,
  type RetryControl,
  type SubmitAttempt,
} from "./LessonPracticeSteps";
import { ContextStepView, CoreKnowledgeStepView, WhyItMattersStepView } from "./LessonReadingSteps";

const STEP_LABEL: Record<LessonStep["type"], string> = {
  context: "Understand",
  core_knowledge: "Explore",
  why_it_matters: "Apply",
  guided_practice: "Apply",
  open_practice: "Practice",
  check: "Recall",
};

const JOURNEY_RANK: Record<LessonStep["type"], number> = {
  context: 0,
  core_knowledge: 1,
  why_it_matters: 2,
  guided_practice: 3,
  check: 4,
  open_practice: 5,
};

const STAGE_RAIL = ["Understand", "Explore", "Apply", "Recall", "Practice", "Improve"] as const;

const STEP_ICON: Record<LessonStep["type"], typeof BookOpen> = {
  context: Compass,
  core_knowledge: BookOpen,
  why_it_matters: TrendingUp,
  guided_practice: Target,
  open_practice: MessageSquareText,
  check: ClipboardCheck,
};

export interface LessonSequenceScreenProps {
  screen: LessonSequenceScreenType;
  moduleId?: string;
  onStepComplete: () => void;
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void;
  /** Admin preview: no attempts recorded, open practice shows the model answer. */
  preview?: boolean;
}

type PracticeItem = LessonGuidedPracticeStep | LessonOpenPracticeStep | LessonCheckQuestion;

/** One try at a practice item: the original first, then generated versions after a miss. */
interface Attempt {
  item: PracticeItem;
  fresh: boolean | null;
  choiceId?: string;
  answer?: LessonStepAnswer;
  correct?: boolean;
  result?: LessonStepAttemptResult;
}

const trackKey = (stepId: string, questionId?: string) => (questionId ? `${stepId}:${questionId}` : stepId);

function isResolved(track: Attempt[]): boolean {
  const cur = track[track.length - 1];
  if (!cur || cur.correct === undefined) return false;
  return cur.correct || track.length >= MAX_TRIES;
}

/**
 * One lesson rendered as an ordered sequence: context → core knowledge → why it
 * matters → guided practice → open practice → check. Footer Continue walks the
 * steps and stays locked on practice until each item is answered correctly
 * (a miss offers a fresh version on the same key point, up to MAX_TRIES).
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
  const steps = useMemo(
    () =>
      (Array.isArray(payload?.steps) ? payload.steps : [])
        // Older copy-cleanup passes rewrote "core_knowledge" to "core knowledge" in stored content.
        .map((s) => ({ ...s, type: String(s.type ?? "").trim().replace(/[\s-]+/g, "_") }) as LessonStep)
        .filter((s) => s.type !== "check" || Array.isArray(s.questions))
        .sort((a, b) => (JOURNEY_RANK[a.type] ?? 9) - (JOURNEY_RANK[b.type] ?? 9)),
    [payload],
  );
  const keyPointText = useMemo(() => {
    const map = new Map<string, string>();
    for (const kp of payload?.keyPoints ?? []) map.set(kp.id, kp.text);
    return map;
  }, [payload]);

  const [stepIdx, setStepIdx] = useState(0);
  const [tracks, setTracks] = useState<Record<string, Attempt[]>>({});
  const [loadingKeys, setLoadingKeys] = useState<Record<string, boolean>>({});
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

  const recordVisual = useCallback(
    (stepId: string, interaction: "hotspot_view" | "model_explore", hotspotId?: string) => {
      if (!canRecord || !moduleId) return;
      void submitLessonStepAttempt(moduleId, {
        blockId: screen.id,
        stepId,
        interaction,
        hotspotId,
      }).catch(() => undefined);
    },
    [canRecord, moduleId, screen.id],
  );

  const trackOf = useCallback(
    (key: string, original: PracticeItem): Attempt[] =>
      tracks[key]?.length ? tracks[key] : [{ item: original, fresh: null }],
    [tracks],
  );

  const patchCurrent = useCallback((key: string, original: PracticeItem, patch: Partial<Attempt>) => {
    setTracks((prev) => {
      const t = prev[key]?.length ? [...prev[key]] : [{ item: original, fresh: null }];
      t[t.length - 1] = { ...t[t.length - 1], ...patch };
      return { ...prev, [key]: t };
    });
  }, []);

  const requestVariant = useCallback(
    async (key: string, stepId: string, original: PracticeItem, questionId?: string) => {
      const attempt = trackOf(key, original).length;
      setLoadingKeys((p) => ({ ...p, [key]: true }));
      let next: Attempt | null = null;
      if (canRecord && moduleId) {
        const res = await fetchLessonStepVariant<PracticeItem>(moduleId, {
          blockId: screen.id,
          stepId,
          questionId,
          attempt,
        }).catch(() => null);
        if (res?.data?.item) next = { item: res.data.item, fresh: res.data.fresh };
      }
      // Offline / preview: same item, new id → the player reshuffles option order.
      next ??= { item: { ...original, id: `${original.id}-v${attempt}` } as PracticeItem, fresh: false };
      setTracks((prev) => {
        const t = prev[key]?.length ? prev[key] : [{ item: original, fresh: null }];
        return { ...prev, [key]: [...t, next as Attempt] };
      });
      setLoadingKeys((p) => ({ ...p, [key]: false }));
    },
    [canRecord, moduleId, screen.id, trackOf],
  );

  const retryFor = useCallback(
    (track: Attempt[], key: string, onRetry: () => void): RetryControl => {
      const cur = track[track.length - 1];
      const missed = cur.correct === false;
      return {
        tries: track.length,
        canRetry: missed && track.length < MAX_TRIES,
        exhausted: missed && track.length >= MAX_TRIES,
        loading: Boolean(loadingKeys[key]),
        fresh: cur.fresh,
        onRetry,
      };
    },
    [loadingKeys],
  );

  const stepDone = useCallback(
    (step: LessonStep | undefined): boolean => {
      if (!step) return false;
      if (step.type === "guided_practice" || step.type === "open_practice") {
        return isResolved(trackOf(step.id, step));
      }
      if (step.type === "check") {
        return (step.questions ?? []).every((q) => isResolved(trackOf(trackKey(step.id, q.id), q)));
      }
      return true;
    },
    [trackOf],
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

  const firstTries = collectFirstTries(steps, tracks);
  const lessonMisses = [...new Set(firstTries.filter((f) => f.correct === false && f.keyPointId).map((f) => f.keyPointId as string))];
  const graded = firstTries.filter((f) => f.counted && f.correct !== undefined);
  const CurrentIcon = STEP_ICON[current.type] ?? BookOpen;

  return (
    <div
      ref={scrollRef}
      className="mx-auto flex w-full max-w-[920px] flex-1 flex-col overflow-y-auto px-6 pb-[110px] pt-8 sm:px-10 sm:pt-12"
      style={{ fontFamily: "var(--font-app)" }}
    >
      {preview ? <AdminQualityNote payload={payload} /> : null}
      <header className="mb-8 shrink-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
        <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[color:var(--t1)]">SalesNest</p>
            <p className="truncate text-sm text-[color:var(--t2)]">{payload.title}</p>
          </div>
          {preview ? (
            <span className="shrink-0 rounded-full border border-[color:var(--line2)] px-2.5 py-1 text-xs font-medium text-[color:var(--t2)]">
              Rep preview
            </span>
          ) : (
            <p className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-[color:var(--t2)]">
              <CurrentIcon className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
              {STEP_LABEL[current.type]}
            </p>
          )}
        </div>
        <ol className="flex items-center gap-1 overflow-x-auto px-4 py-3" aria-label="Lesson stages">
          {STAGE_RAIL.map((label, i) => {
            const currentLabel = allDone && isLast ? "Improve" : STEP_LABEL[current.type];
            const currentIndex = STAGE_RAIL.indexOf(currentLabel as (typeof STAGE_RAIL)[number]);
            const active = i === currentIndex;
            const done = i < currentIndex;
            return (
              <li key={label} className="flex min-w-0 flex-1 items-center gap-1">
                <span
                  className={cn(
                    "truncate text-xs font-semibold",
                    active ? "text-[color:var(--blue)]" : done ? "text-[color:var(--t1)]" : "text-[color:var(--t2)]",
                  )}
                >
                  {label}
                </span>
                {i < STAGE_RAIL.length - 1 ? (
                  <span className="h-px flex-1 bg-[color:var(--line2)]" aria-hidden />
                ) : null}
              </li>
            );
          })}
        </ol>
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
            <ContextStepView step={current} fallbackTitle={payload.title} />
          ) : current.type === "core_knowledge" ? (
            <CoreKnowledgeStepView
              step={current}
              onHotspotView={(hotspotId) => recordVisual(current.id, "hotspot_view", hotspotId)}
              onExplore={() => recordVisual(current.id, "model_explore")}
            />
          ) : current.type === "why_it_matters" ? (
            <WhyItMattersStepView step={current} />
          ) : current.type === "guided_practice" ? (
            (() => {
              const track = trackOf(current.id, current);
              const cur = track[track.length - 1];
              return (
                <GuidedPracticeStepView
                  key={cur.item.id}
                  step={cur.item as LessonGuidedPracticeStep}
                  answeredChoiceId={cur.choiceId ?? null}
                  submitAttempt={submitAttempt}
                  record={track.length === 1}
                  retry={retryFor(track, current.id, () => void requestVariant(current.id, current.id, current))}
                  onAnswered={(choiceId, outcome) =>
                    patchCurrent(current.id, current, { choiceId, correct: outcome.correct })
                  }
                />
              );
            })()
          ) : current.type === "open_practice" ? (
            (() => {
              const track = trackOf(current.id, current);
              const cur = track[track.length - 1];
              return (
                <OpenPracticeStepView
                  key={cur.item.id}
                  stepId={current.id}
                  step={cur.item as LessonOpenPracticeStep}
                  isVariant={track.length > 1 && cur.fresh === true}
                  result={cur.result ?? null}
                  gradingAvailable={canRecord}
                  submitAttempt={submitAttempt}
                  moduleId={moduleId}
                  blockId={screen.id}
                  preview={preview}
                  retry={retryFor(track, current.id, () => void requestVariant(current.id, current.id, current))}
                  onGraded={(res) =>
                    patchCurrent(current.id, current, { result: res, correct: res.correct !== false })
                  }
                />
              );
            })()
          ) : current.type === "check" ? (
            <>
              <CheckStepView
                step={current}
                roundFor={(q): CheckRound => {
                  const key = trackKey(current.id, q.id);
                  const track = trackOf(key, q);
                  const cur = track[track.length - 1];
                  return {
                    item: cur.item as LessonCheckQuestion,
                    answer: cur.answer,
                    correct: cur.correct,
                    resolved: isResolved(track),
                    retry: retryFor(track, key, () => void requestVariant(key, current.id, q, q.id)),
                  };
                }}
                onAnswer={(q, round, value) => {
                  if (round.correct !== undefined) return;
                  const key = trackKey(current.id, q.id);
                  const correct = gradeLocally(round.item, value);
                  patchCurrent(key, q, { answer: value, correct });
                  if (round.retry.tries === 1) {
                    void submitAttempt({ stepId: current.id, questionId: q.id, answer: value });
                  }
                }}
              />
            </>
          ) : null}
          {allDone && isLast ? (
            <LessonSummary
              answered={graded.length}
              correct={graded.filter((f) => f.correct).length}
              misses={lessonMisses.map((id) => keyPointText.get(id) || "").filter(Boolean)}
              moduleWeak={moduleWeak}
            />
          ) : null}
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

/** First try per practice item (later versions never change the score). */
function collectFirstTries(
  steps: LessonStep[],
  tracks: Record<string, Attempt[]>,
): Array<{ correct?: boolean; keyPointId?: string; counted: boolean }> {
  const out: Array<{ correct?: boolean; keyPointId?: string; counted: boolean }> = [];
  for (const s of steps) {
    if (s.type === "guided_practice" || s.type === "open_practice") {
      const first = tracks[s.id]?.[0];
      const correct = s.type === "open_practice" ? (first?.result?.correct ?? undefined) : first?.correct;
      out.push({ correct: correct ?? undefined, keyPointId: s.keyPointId, counted: s.type === "guided_practice" });
    }
    if (s.type === "check") {
      for (const q of s.questions ?? []) {
        const first = tracks[trackKey(s.id, q.id)]?.[0];
        out.push({ correct: first?.correct, keyPointId: q.keyPointId, counted: true });
      }
    }
  }
  return out;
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
    <div className="mt-10 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4">
      <div className="flex items-center gap-2">
        <Check className="h-4 w-4 text-[color:var(--g)]" aria-hidden />
        <p className="text-sm font-semibold text-[color:var(--t1)]">Improve</p>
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
