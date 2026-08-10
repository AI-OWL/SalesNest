"use client";

import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";
import { normalizeIntroPayload } from "../normalizeIntroPayload";
import { cn } from "@/lib/utils";
import { renderStyledBlock } from "../renderInlineMarkup";
import { ModuleOverviewBriefing } from "./ModuleOverviewBriefing";

export interface IntroCardProps {
  screen: IntroScreen;
  onComplete: () => void;
  /** Called when user clicks Enter Module — use to advance to first block. */
  onEnterBuilding?: () => void;
  /** When true (default), show the module label pill (e.g. INTRO). Admin preview can hide it. */
  showModuleLabelBadge?: boolean;
  /** Exit intro / return to editor or module map. */
  onBack?: () => void;
  backLabel?: string;
  /** Library / editor preview — readable layout without gamer shell or Enter CTA. */
  variant?: "learner" | "admin";
  /** Course position for overview header (1-based). */
  moduleIndex?: number | null;
  totalModules?: number | null;
  estimatedMinutes?: number | null;
  /** Slim header progress (0–100). */
  progressPercent?: number;
}

/**
 * IntroCard — module overview / enter gate.
 */
type ObjectiveItem = { num: string; text: string; tag: string };

const DEFAULT_STEPS: ObjectiveItem[] = [
  { num: "01", text: "Review the key ideas and examples", tag: "read" },
  { num: "02", text: "Practice applying them in guided activities", tag: "apply" },
  { num: "03", text: "Complete the module assessment", tag: "voice" },
];

function deriveLearningObjectives(p: ReturnType<typeof normalizeIntroPayload>): string[] {
  const fromOutcomes = p.companyOverview?.outcomes ?? [];
  if (fromOutcomes.length) return fromOutcomes.slice(0, 4);
  const fromLearn = p.companyOverview?.learnItems ?? [];
  if (fromLearn.length) return fromLearn.slice(0, 4);
  const fromWhat = p.whatYoullDo ?? [];
  if (fromWhat.length) return fromWhat.slice(0, 4);
  return [
    "Explain the core ideas this module covers",
    "Describe how they apply in real conversations",
    "Identify the common mistakes to avoid",
    "Recall the steps every module follows",
  ];
}

function deriveSteps(p: ReturnType<typeof normalizeIntroPayload>): ObjectiveItem[] {
  if (p.objectives?.length) {
    return p.objectives.map((o, i) => ({
      num: o.num || String(i + 1).padStart(2, "0"),
      text: o.text,
      tag: o.tag || (i === 0 ? "read" : i === 1 ? "apply" : "voice"),
    }));
  }
  return DEFAULT_STEPS;
}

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
  const floorLabel = p.floorLabel ?? "Mission briefing";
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
    text: "Complete to unlock next module",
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
      rewardTitle={reward.text}
      rewardSubtitle="Finish all three steps to earn your reward and progress"
      estimatedMinutes={est}
      moduleIndex={moduleIndex}
      totalModules={totalModules}
      progressPercent={progressPercent}
      floorLabel={floorLabel.toLowerCase()}
      onBack={onBack}
      backLabel={backLabel}
      onEnter={() => {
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
  const fontApp = "var(--font-app)";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex w-full shrink-0 flex-col px-6 pb-8 pt-8"
    >
      <header className="mb-8 border-b border-[color:var(--line2)] pb-6">
        {floorLabel ? (
          <p
            className="text-sm font-medium text-[color:var(--muted-foreground)]"
            style={{ fontFamily: fontApp }}
          >
            {floorLabel}
          </p>
        ) : null}
        <h1
          className={cn(
            "text-3xl font-extrabold tracking-tight text-[color:var(--foreground)] md:text-4xl",
            floorLabel && "mt-1",
          )}
          style={{ fontFamily: fontApp }}
        >
          {title}
          {titleAccent ? (
            <span className="mt-1 block text-[color:var(--blue)]">{titleAccent}</span>
          ) : null}
        </h1>
        <motion.div
          aria-hidden
          className="mt-3 h-[3px] w-14 rounded-full bg-[color:var(--blue)]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          style={{ originX: 0 }}
        />
      </header>

      <div className="mx-auto w-full max-w-3xl space-y-8">
        {subtitle ? (
          <p
            className="text-[15px] leading-[1.75] text-[color:var(--foreground)]"
            style={{ fontFamily: fontApp }}
          >
            {subtitle}
          </p>
        ) : null}

        {introBody ? (
          <section>
            <h2
              className="mb-3 text-lg font-bold text-[color:var(--foreground)]"
              style={{ fontFamily: fontApp }}
            >
              {missionTitle ?? "About this module"}
            </h2>
            {renderStyledBlock(introBody, {
              className: "text-[15px] leading-[1.75] text-[color:var(--muted-foreground)]",
              style: { fontFamily: fontApp },
            })}
          </section>
        ) : missionTitle && !introBody ? (
          <h2
            className="text-lg font-bold text-[color:var(--foreground)]"
            style={{ fontFamily: fontApp }}
          >
            {missionTitle}
          </h2>
        ) : null}

        {objectives.length > 0 ? (
          <section className="space-y-3">
            <p
              className="text-sm font-semibold text-[color:var(--blue)]"
              style={{ fontFamily: fontApp }}
            >
              What you&apos;ll do
            </p>
            <ol className="space-y-2.5">
              {objectives.map((obj) => (
                <li
                  key={obj.num}
                  className="flex items-start gap-3 text-[15px] leading-relaxed text-[color:var(--foreground)]"
                  style={{ fontFamily: fontApp }}
                >
                  <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums tracking-wide text-[color:var(--t2)]">
                    {obj.num}
                  </span>
                  <span className="min-w-0">
                    {obj.text}
                    {obj.tag ? (
                      <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                        {obj.tag}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {reward.text ? (
          <section>
            <p
              className="text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]"
              style={{ fontFamily: fontApp }}
            >
              {reward.label}
            </p>
            <p
              className="mt-2 flex items-start gap-3 text-[15px] font-medium leading-snug text-[color:var(--foreground)]"
              style={{ fontFamily: fontApp }}
            >
              <span className="text-xl" aria-hidden>
                {reward.icon}
              </span>
              {reward.text}
            </p>
          </section>
        ) : null}
      </div>
    </motion.div>
  );
}
