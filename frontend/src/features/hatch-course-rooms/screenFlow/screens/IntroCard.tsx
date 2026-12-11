"use client";

import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";
import { normalizeIntroPayload } from "../normalizeIntroPayload";
import { unlockCoachAudio } from "../tutorShell/coach";
import { ModuleOverviewBriefing } from "./ModuleOverviewBriefing";

export interface IntroCardProps {
  screen: IntroScreen;
  onComplete: () => void;
  /** Advance past intro into the first lesson block. */
  onEnterBuilding?: () => void;
  showModuleLabelBadge?: boolean;
  onBack?: () => void;
  backLabel?: string;
  variant?: "learner" | "admin";
  /** Canonical module title from the course (preferred over payload title split). */
  moduleTitle?: string | null;
  moduleIndex?: number | null;
  totalModules?: number | null;
  estimatedMinutes?: number | null;
  /** Lesson video minutes when available from module screens. */
  videoMinutes?: number | null;
  progressPercent?: number;
  /** Titles of this module's lessons, in order; shown as the learning path. */
  lessonTitles?: string[];
}

type ObjectiveItem = { num: string; text: string; tag: string };

const DEFAULT_STEPS: ObjectiveItem[] = [
  { num: "01", text: "Read the short lesson", tag: "read" },
  { num: "02", text: "Practice what you just learned", tag: "apply" },
  { num: "03", text: "Finish with a quick voice check", tag: "voice" },
];

function rewriteVideoStepCopy(text: string): string {
  const t = text.trim();
  if (/watch the short lesson video/i.test(t)) return "Read the short lesson";
  if (/watch the lesson video/i.test(t)) return "Read the lesson";
  if (/watch a short (lesson )?video/i.test(t)) return "Read the short lesson";
  if (/watch the (short )?lesson/i.test(t)) return "Read the lesson";
  return t.replace(/\blesson video\b/gi, "lesson");
}

function deriveLearningObjectives(p: ReturnType<typeof normalizeIntroPayload>): string[] {
  const fromOverview = [...(p.companyOverview?.learnItems ?? []), ...(p.companyOverview?.outcomes ?? [])];
  const unique = fromOverview.filter(
    (t, i) => fromOverview.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i,
  );
  if (unique.length) return unique.slice(0, 4);
  const fromWhat = p.whatYoullDo ?? [];
  if (fromWhat.length) return fromWhat.slice(0, 4);
  // Fall back to objective texts when CMS didn't ship a separate outcomes list.
  const fromObjectives = (p.objectives ?? [])
    .map((o) => o.text.trim())
    .filter((t) => t.length > 12 && !/^watch the lesson|^read the (short )?lesson/i.test(t));
  if (fromObjectives.length) return fromObjectives.slice(0, 4);
  return [
    "Explain the key ideas in plain language",
    "Practice them in a short activity",
    "Show you're ready in a quick voice check",
  ];
}

function deriveSteps(
  p: ReturnType<typeof normalizeIntroPayload>,
  lessonTitles: string[],
  learningObjectives: string[],
): ObjectiveItem[] {
  if (lessonTitles.length) {
    const lessons = lessonTitles.slice(0, 5).map((text, i) => ({
      num: String(i + 1).padStart(2, "0"),
      text,
      tag: "learn",
    }));
    return [
      ...lessons,
      {
        num: String(lessons.length + 1).padStart(2, "0"),
        text: "Prove it in the knowledge check and voice check",
        tag: "voice",
      },
    ];
  }
  const learned = new Set(learningObjectives.map((t) => t.toLowerCase()));
  const objectivesRepeatLearning = (p.objectives ?? []).some((o) => learned.has(o.text.trim().toLowerCase()));
  if (p.objectives?.length && !objectivesRepeatLearning) {
    return p.objectives.slice(0, 3).map((o, i) => ({
      num: o.num || String(i + 1).padStart(2, "0"),
      text: rewriteVideoStepCopy(o.text),
      tag: o.tag || (i === 0 ? "read" : i === 1 ? "apply" : "voice"),
    }));
  }
  return DEFAULT_STEPS;
}

function normalizeFloorLabel(raw: string): string {
  const t = raw.trim();
  if (!t || /^mission briefing$/i.test(t)) return "Module overview";
  return t;
}

/** Resolve the full module name for the intro heading. */
function resolveIntroDisplayTitle(
  p: ReturnType<typeof normalizeIntroPayload>,
  moduleTitle?: string | null,
): string {
  const fromModule = (moduleTitle ?? "").trim();
  if (fromModule) return fromModule;

  const primary = (p.title ?? "").trim();
  const accent = (p.titleAccent ?? "").trim();
  if (primary && accent) {
    if (primary.toLowerCase().includes(accent.toLowerCase())) return primary;
    return `${primary} ${accent}`.trim();
  }
  if (primary && !/^module intro$/i.test(primary)) return primary;
  if (accent) return accent;

  const floor = (p.floorLabel ?? "").trim();
  if (floor && !/^module overview$/i.test(floor) && !/^mission briefing$/i.test(floor)) {
    return floor;
  }
  return primary || "Module";
}

/**
 * IntroCard — module start gate.
 * Learner always uses ModuleOverviewBriefing (never the old cinematic split).
 */
export function IntroCard({
  screen,
  onComplete,
  onEnterBuilding,
  showModuleLabelBadge = true,
  onBack,
  backLabel = "Back to course",
  variant = "learner",
  moduleTitle = null,
  moduleIndex = null,
  totalModules = null,
  estimatedMinutes = null,
  videoMinutes = null,
  progressPercent = 0,
  lessonTitles = [],
}: IntroCardProps) {
  const p = useMemo(
    () => normalizeIntroPayload(screen.payload as unknown as Record<string, unknown>),
    [screen.payload],
  );
  const displayTitle = resolveIntroDisplayTitle(p, moduleTitle);
  const floorLabel = normalizeFloorLabel(p.floorLabel ?? "Module overview");
  const objectives: ObjectiveItem[] =
    p.objectives?.length
      ? p.objectives
      : p.whatYoullDo?.map((text, i) => ({
          num: String(i + 1).padStart(2, "0"),
          text,
          tag: "",
        })) ?? DEFAULT_STEPS;
  const reward = p.reward ?? {
    icon: "🎯",
    label: "Reward",
    text: "Finish this module to unlock the next one",
  };

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  void showModuleLabelBadge;

  if (variant === "admin") {
    return (
      <AdminIntroPreview
        title={displayTitle}
        floorLabel={floorLabel}
        objectives={objectives}
        reward={reward}
      />
    );
  }

  const learningObjectives = deriveLearningObjectives(p);
  const steps = deriveSteps(p, lessonTitles, learningObjectives);
  const est = estimatedMinutes ?? p.estimatedMinutes ?? null;

  return (
    <ModuleOverviewBriefing
      title={displayTitle}
      learningObjectives={learningObjectives}
      steps={steps}
      rewardTitle={
        /complete to unlock/i.test(reward.text)
          ? "Finish this module to unlock the next one"
          : reward.text
      }
      estimatedMinutes={est}
      videoMinutes={videoMinutes}
      moduleIndex={moduleIndex}
      totalModules={totalModules}
      progressPercent={progressPercent}
      floorLabel={floorLabel}
      onBack={onBack}
      backLabel={backLabel}
      onEnter={() => {
        // Unlock TTS on this click so the coach welcome can speak next.
        unlockCoachAudio();
        p.onEnter?.();
        onEnterBuilding?.();
      }}
    />
  );
}

function AdminIntroPreview({
  title,
  floorLabel,
  objectives,
  reward,
}: {
  title: string;
  floorLabel?: string;
  objectives: ObjectiveItem[];
  reward: { icon: string; label: string; text: string };
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mx-auto flex w-full max-w-[560px] flex-col px-6 pb-10 pt-8"
    >
      <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
        {floorLabel || "Module overview"}
      </p>
      <h1 className="mt-3 text-sn-2xl font-bold leading-[1.12] tracking-[-0.03em] text-[color:var(--t1)]">
        {title || "Module"}
      </h1>

      {objectives.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
            Your path
          </h2>
          <ol className="mt-3 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
            {objectives.slice(0, 3).map((obj, i) => (
              <li
                key={obj.num}
                className={
                  i < Math.min(objectives.length, 3) - 1
                    ? "flex items-start gap-3 border-b border-[color:var(--line2)] px-4 py-3.5"
                    : "flex items-start gap-3 px-4 py-3.5"
                }
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sn-xs font-bold tabular-nums text-[color:var(--t1)]">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5 text-sn-base font-medium leading-snug text-[color:var(--t1)]">
                  {obj.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {reward.text ? (
        <p className="mt-6 text-sn-sm text-[color:var(--t3)]">{reward.text}</p>
      ) : null}
    </motion.div>
  );
}
