"use client";

import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";
import { normalizeIntroPayload } from "../normalizeIntroPayload";
import { renderStyledBlock } from "../renderInlineMarkup";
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
  moduleIndex?: number | null;
  totalModules?: number | null;
  estimatedMinutes?: number | null;
  /** Lesson video minutes when available from module screens. */
  videoMinutes?: number | null;
  progressPercent?: number;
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
  const fromOutcomes = p.companyOverview?.outcomes ?? [];
  if (fromOutcomes.length) return fromOutcomes.slice(0, 4);
  const fromLearn = p.companyOverview?.learnItems ?? [];
  if (fromLearn.length) return fromLearn.slice(0, 4);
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

function deriveSteps(p: ReturnType<typeof normalizeIntroPayload>): ObjectiveItem[] {
  if (p.objectives?.length) {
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
  moduleIndex = null,
  totalModules = null,
  estimatedMinutes = null,
  videoMinutes = null,
  progressPercent = 0,
}: IntroCardProps) {
  const p = useMemo(
    () => normalizeIntroPayload(screen.payload as unknown as Record<string, unknown>),
    [screen.payload],
  );
  const title = p.title ?? "";
  const titleAccent = p.titleAccent ?? "";
  const subtitle = p.subtitle ?? "";
  const introBody = (p.body ?? "").trim();
  const floorLabel = normalizeFloorLabel(p.floorLabel ?? "Module overview");
  const missionTitle = p.missionTitle ?? "About this module";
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
        title={title}
        titleAccent={titleAccent}
        subtitle={subtitle}
        introBody={introBody}
        floorLabel={floorLabel}
        missionTitle={missionTitle}
        objectives={objectives}
        reward={reward}
      />
    );
  }

  const learningObjectives = deriveLearningObjectives(p);
  const steps = deriveSteps(p);
  const est = estimatedMinutes ?? p.estimatedMinutes ?? null;

  return (
    <ModuleOverviewBriefing
      title={title}
      titleAccent={titleAccent || undefined}
      tagline={subtitle || undefined}
      aboutBody={introBody || undefined}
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
  titleAccent,
  subtitle,
  introBody,
  floorLabel,
  missionTitle,
  objectives,
  reward,
}: {
  title: string;
  titleAccent?: string;
  subtitle?: string;
  introBody?: string;
  floorLabel?: string;
  missionTitle?: string;
  objectives: ObjectiveItem[];
  reward: { icon: string; label: string; text: string };
}) {
  const displayTitle = [title, titleAccent].filter(Boolean).join(" ").trim() || "Module";
  const about =
    introBody?.trim().replace(/\s+/g, " ").slice(0, 220) ||
    subtitle?.trim() ||
    "";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mx-auto flex w-full max-w-[560px] flex-col px-6 pb-10 pt-8"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
        {floorLabel || "Module overview"}
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">
        {displayTitle}
      </h1>
      {about ? (
        <div className="mt-3 text-[15px] leading-relaxed text-[color:var(--t2)]">
          {renderStyledBlock(about, {
            className: "text-[15px] leading-relaxed text-[color:var(--t2)]",
          })}
        </div>
      ) : missionTitle ? (
        <p className="mt-2 text-[14px] text-[color:var(--t3)]">{missionTitle}</p>
      ) : null}

      {objectives.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
            Your path
          </h2>
          <ol className="mt-3 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
            {objectives.slice(0, 3).map((obj, i) => (
              <li
                key={obj.num}
                className={
                  i < Math.min(objectives.length, 3) - 1
                    ? "flex items-start gap-3 border-b border-[color:var(--line2)] px-4 py-3.5"
                    : "flex items-start gap-3 px-4 py-3.5"
                }
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[12px] font-bold tabular-nums text-[color:var(--t1)]">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5 text-[15px] font-medium leading-snug text-[color:var(--t1)]">
                  {obj.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {reward.text ? (
        <p className="mt-6 text-[13px] text-[color:var(--t3)]">{reward.text}</p>
      ) : null}
    </motion.div>
  );
}
