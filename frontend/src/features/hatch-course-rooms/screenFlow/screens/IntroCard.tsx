"use client";

import { useEffect, useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";
import { normalizeIntroPayload } from "../normalizeIntroPayload";
import { cn } from "@/lib/utils";
import { renderStyledBlock } from "../renderInlineMarkup";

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
}

/**
 * IntroCard — "Enter Module" intro. Uses global design tokens.
 */
type ObjectiveItem = { num: string; text: string; tag: string };

const DEFAULT_OBJECTIVES: ObjectiveItem[] = [
  { num: "01", text: "Review the key ideas and examples in this module", tag: "READ" },
  { num: "02", text: "Practice applying them in guided activities", tag: "APPLY" },
  { num: "03", text: "Complete the module assessment to unlock the next step", tag: "VOICE" },
];

function IntroBackButton({
  onBack,
  label,
}: {
  onBack: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="absolute left-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_88%,transparent)] px-3 py-2 text-[13px] font-semibold text-[color:var(--t2)] shadow-sm backdrop-blur-sm transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
      aria-label={label}
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden />
      {label}
    </button>
  );
}

export function IntroCard({
  screen,
  onComplete,
  onEnterBuilding,
  showModuleLabelBadge = true,
  onBack,
  backLabel = "Back",
  variant = "learner",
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
        })) ?? DEFAULT_OBJECTIVES;
  const reward = p.reward ?? { icon: "🎯", label: "Reward", text: "Complete to unlock next module" };
  const accentColor = p.accentColor ?? "cyan";
  const buildingSvg = p.buildingSvg;
  const isBlue = accentColor === "cyan";

  const overview = p.companyOverview;
  const useOverviewLayout =
    overview &&
    ((overview.learnItems?.length ?? 0) > 0 || (overview.outcomes?.length ?? 0) > 0);

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  if (variant === "admin") {
    if (useOverviewLayout && overview) {
      return (
        <CompanyOverviewIntro
          title={title}
          titleAccent={titleAccent}
          subtitle={subtitle || introBody}
          overview={overview}
          showEnter={false}
          onBack={onBack}
          backLabel={backLabel}
          onEnter={() => {
            p.onEnter?.();
            onEnterBuilding?.();
          }}
        />
      );
    }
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

  if (useOverviewLayout && overview) {
    return (
      <CompanyOverviewIntro
        title={title}
        titleAccent={titleAccent}
        subtitle={subtitle || introBody}
        overview={overview}
        onBack={onBack}
        backLabel={backLabel}
        onEnter={() => {
          p.onEnter?.();
          onEnterBuilding?.();
        }}
      />
    );
  }

  const fontApp = "var(--font-app)";
  const supportLine = (() => {
    const raw = (introBody || subtitle || "").trim();
    if (!raw) return "";
    // Keep one short breath on the intro — strip markup-ish noise lightly
    const plain = raw.replace(/[#*_`]/g, " ").replace(/\s+/g, " ").trim();
    const first = plain.split(/(?<=[.!?])\s+/)[0] || plain;
    return first.length > 140 ? `${first.slice(0, 137).trim()}…` : first;
  })();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 80% 55% at 50% 0%, color-mix(in oklab, var(--blue) 12%, transparent), transparent 60%), var(--bg)",
      }}
    >
      {onBack ? <IntroBackButton onBack={onBack} label={backLabel} /> : null}

      <div className="relative z-[1] mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-20 text-center sm:px-10">
        {floorLabel ? (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mb-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--t2)]"
            style={{ fontFamily: fontApp }}
          >
            {floorLabel}
          </motion.p>
        ) : null}

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.4 }}
          className="text-4xl font-extrabold leading-[1.1] tracking-tight text-[color:var(--t1)] sm:text-5xl"
          style={{ fontFamily: fontApp }}
        >
          {title}
          {titleAccent ? (
            <span className="mt-1 block font-extrabold text-[color:var(--blue)]">
              {titleAccent}
            </span>
          ) : null}
        </motion.h1>

        {supportLine ? (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, duration: 0.4 }}
            className="mt-5 max-w-md text-[15px] leading-relaxed text-[color:var(--t2)] sm:text-base"
            style={{ fontFamily: fontApp }}
          >
            {supportLine}
          </motion.p>
        ) : null}

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.4 }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            p.onEnter?.();
            onEnterBuilding?.();
          }}
          className="mt-10 inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-[15px] font-semibold text-white"
          style={{
            fontFamily: fontApp,
            background: "var(--blue)",
            boxShadow:
              "0 12px 32px color-mix(in oklab, var(--blue) 28%, transparent)",
          }}
        >
          Enter module
          <span aria-hidden>→</span>
        </motion.button>
      </div>
    </motion.div>
  );
}

// ── Objective row  ·  .bi-obj ────────────────────────────────────────────────

interface ObjectiveRowProps {
  num: string;   // "01"
  text: string;
  tag: string;   // "READ + QUIZ"
  /** Admin preview: tighter rows */
  compact?: boolean;
}


/** Default module icon — open book silhouette for intro. */
function DefaultBookIcon({ accent }: { accent: string }) {
  return (
    <svg
      width="124"
      height="92"
      viewBox="0 0 124 92"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      style={{ maxWidth: "100%", height: "auto" }}
    >
      <path
        d="M12 16 C28 8, 44 8, 60 16 V80 C44 72, 28 72, 12 80 Z"
        fill={accent}
        fillOpacity="0.14"
        stroke={accent}
        strokeWidth="2"
      />
      <path
        d="M112 16 C96 8, 80 8, 64 16 V80 C80 72, 96 72, 112 80 Z"
        fill={accent}
        fillOpacity="0.14"
        stroke={accent}
        strokeWidth="2"
      />
      <path d="M62 14 V82" stroke={accent} strokeOpacity="0.7" strokeWidth="2" />
      <path d="M18 24 C31 18, 43 18, 56 24" stroke={accent} strokeOpacity="0.55" strokeWidth="1.6" />
      <path d="M18 34 C31 28, 43 28, 56 34" stroke={accent} strokeOpacity="0.45" strokeWidth="1.4" />
      <path d="M68 24 C81 18, 93 18, 106 24" stroke={accent} strokeOpacity="0.55" strokeWidth="1.6" />
      <path d="M68 34 C81 28, 93 28, 106 34" stroke={accent} strokeOpacity="0.45" strokeWidth="1.4" />
    </svg>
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

function CompanyOverviewIntro({
  title,
  titleAccent,
  subtitle,
  overview,
  onEnter,
  onBack,
  backLabel = "Back",
  showEnter = true,
}: {
  title: string;
  titleAccent?: string;
  subtitle?: string;
  overview: NonNullable<IntroScreen["payload"]["companyOverview"]>;
  onEnter: () => void;
  onBack?: () => void;
  backLabel?: string;
  showEnter?: boolean;
}) {
  const colClass =
    "rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 sm:p-6 text-left";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="relative flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[color:var(--s1)] p-6 sm:p-8"
    >
      {onBack ? <IntroBackButton onBack={onBack} label={backLabel} /> : null}
      <header className={cn("mb-6 shrink-0 border-b border-[color:var(--line2)] pb-6", onBack && "pt-10")}>
        <h1 className="text-2xl font-extrabold tracking-tight text-[color:var(--foreground)] sm:text-3xl md:text-4xl">
          {title}
          {titleAccent ? (
            <span className="mt-1 block text-[color:var(--blue)]">{titleAccent}</span>
          ) : null}
        </h1>
        {subtitle ? (
          <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-[color:var(--muted-foreground)]">
            {subtitle}
          </p>
        ) : null}
        <motion.div
          aria-hidden
          className="mt-4 h-[3px] w-14 rounded-full bg-[color:var(--blue)]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          style={{ originX: 0 }}
        />
      </header>

      <motion.div
        className="grid flex-1 gap-4 md:grid-cols-3"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.08 }}
      >
        <section className={cn(colClass, "shadow-[0_12px_32px_hsl(var(--foreground)/0.05)]")}>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[color:var(--t1)]">
            {overview.learnHeading ?? "Understanding the company you represent"}
          </h2>
          <p className="mb-2 text-xs text-[color:var(--t3)]">In this module, you&apos;ll learn:</p>
          <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-[color:var(--t2)]">
            {overview.learnItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className={cn(colClass, "shadow-[0_12px_32px_hsl(var(--foreground)/0.05)]")}>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[color:var(--t1)]">
            {overview.outcomesHeading ?? "By the end of this module you should be able to"}
          </h2>
          <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-[color:var(--t2)]">
            {overview.outcomes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className={cn(colClass, "shadow-[0_12px_32px_hsl(var(--foreground)/0.05)]")}>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[color:var(--t1)]">
            {overview.certificationHeading ?? "Certification preview"}
          </h2>
          <p className="mb-3 text-sm leading-relaxed text-[color:var(--t2)]">
            {overview.certificationIntro ??
              "At the end of this module, you'll complete a live voice certification where you explain the company in your own words."}
          </p>
          <p className="mb-2 text-xs font-medium text-[color:var(--t3)]">
            {overview.certificationCriteriaHeading ??
              "Hatch will evaluate and provide constructive feedback on:"}
          </p>
          <ul className="list-inside list-disc space-y-1.5 text-sm text-[color:var(--t2)]">
            {overview.certificationCriteria.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </motion.div>

      {showEnter ? (
        <div className="mt-6 flex shrink-0 justify-center sm:justify-end">
          <button
            type="button"
            onClick={onEnter}
            className="rounded-xl bg-[color:var(--blue)] px-8 py-3 text-sm font-semibold text-white shadow-none transition-opacity hover:opacity-90"
          >
            Enter module
          </button>
        </div>
      ) : null}
    </motion.div>
  );
}

function ObjectiveRow({ num, text, tag, compact }: ObjectiveRowProps) {
  const bar = compact ? 2 : 3;
  const pad = compact ? "8px 10px" : "12px 14px";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: compact ? "22px 1fr" : "28px 1fr",
        gap: compact ? 8 : 10,
        alignItems: "start",
        padding: pad,
        borderRadius: 14,
        background: "color-mix(in oklab, var(--s1) 70%, transparent)",
        border: "1px solid var(--line2)",
        position: "relative",
        overflow: "hidden",
        boxShadow: "inset 0 1px 0 hsl(0 0% 100% / 0.35)",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: bar,
          background: "var(--blue)",
          borderRadius: "2px 0 0 2px",
        }}
      />

      <span
        style={{
          fontFamily: "var(--font-app)",
          fontSize: compact ? "0.68rem" : "0.75rem",
          color: "var(--blue)",
          fontWeight: 700,
          paddingTop: 2,
        }}
      >
        {num}
      </span>

      <div>
        <div
          style={{
            fontSize: compact ? "0.8rem" : "0.9rem",
            lineHeight: 1.5,
            color: "var(--t1)",
          }}
        >
          {text}
        </div>
        {tag ? (
          <span
            style={{
              marginTop: 5,
              display: "inline-block",
              fontFamily: "var(--font-app)",
              fontSize: "0.58rem",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              padding: "2px 7px",
              borderRadius: 6,
              border: "1px solid color-mix(in oklab, var(--blue) 30%, var(--line2))",
              color: "var(--blue)",
              background: "color-mix(in oklab, var(--blue) 8%, transparent)",
            }}
          >
            {tag}
          </span>
        ) : null}
      </div>
    </div>
  );
}