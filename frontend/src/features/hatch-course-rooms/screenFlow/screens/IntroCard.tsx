"use client";

import { useEffect, useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";
import { normalizeIntroPayload } from "../normalizeIntroPayload";
import { cn } from "@/lib/utils";

export interface IntroCardProps {
  screen: IntroScreen;
  onComplete: () => void;
  /** Called when user clicks Enter Module , use to advance to first block. */
  onEnterBuilding?: () => void;
  /** When true (default), show the module label pill (e.g. INTRO). Admin preview can hide it. */
  showModuleLabelBadge?: boolean;
  /** Exit intro / return to editor or module map. */
  onBack?: () => void;
  backLabel?: string;
  /** Library / editor preview — same learner intro layout; Enter is non-interactive. */
  variant?: "learner" | "admin";
}

/**
 * IntroCard , "Enter Module" intro. Uses global design tokens.
 */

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

  const overview = p.companyOverview;
  const useOverviewLayout =
    overview &&
    ((overview.learnItems?.length ?? 0) > 0 || (overview.outcomes?.length ?? 0) > 0);

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  if (useOverviewLayout && overview) {
    return (
      <CompanyOverviewIntro
        title={title}
        titleAccent={titleAccent}
        subtitle={subtitle || introBody}
        overview={overview}
        showEnter={variant !== "admin"}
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
  const isAdmin = variant === "admin";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className={cn(
        "relative flex w-full flex-col overflow-hidden",
        isAdmin ? "min-h-[min(28rem,70vh)] rounded-xl" : "h-full min-h-0",
      )}
      style={{
        background:
          "radial-gradient(ellipse 80% 55% at 50% 0%, color-mix(in oklab, var(--blue) 12%, transparent), transparent 60%), var(--bg)",
      }}
    >
      {onBack ? <IntroBackButton onBack={onBack} label={backLabel} /> : null}

      <div className="relative z-[1] mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-20">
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

        {/* Admin preview: same Enter affordance as learner, non-interactive */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.4 }}
          whileHover={isAdmin ? undefined : { y: -2 }}
          whileTap={isAdmin ? undefined : { scale: 0.98 }}
          disabled={isAdmin}
          aria-disabled={isAdmin}
          onClick={
            isAdmin
              ? undefined
              : () => {
                  p.onEnter?.();
                  onEnterBuilding?.();
                }
          }
          className={cn(
            "mt-10 inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-[15px] font-semibold text-white",
            isAdmin && "cursor-default opacity-90",
          )}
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
