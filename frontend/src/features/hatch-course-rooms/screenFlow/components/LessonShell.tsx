"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { TopProgress } from "./TopProgress";
import { ActionBar } from "./ActionBar";
import { LessonTopActions } from "./LessonTopActions";
import { LessonXpToast } from "./LessonXpToast";
import { cn } from "@/lib/utils";
import { useLessonTopBarTimer } from "../checkpoints/lessonTopBarTimer";

export interface LessonShellProps {
  /** Real 0–100 completion from course/module work (not screen index). */
  progressPercent: number;
  /** Header title — typically "Module N — Title". */
  headerTitle?: string;
  onBack: () => void;
  onContinue: () => void;
  onStepBack?: () => void;
  continueDisabled: boolean;
  continueLabel?: string;
  showBackButton?: boolean;
  /** When true, footer (ActionBar) is hidden — e.g. for intro screens. */
  hideFooter?: boolean;
  /**
   * When true with footer visible, skip the large scroll clearance pad so
   * full-bleed call UIs can dock controls just above the ActionBar.
   * Pass `"none"` when the screen manages its own clearance (e.g. mentor chat composer).
   */
  flushMainPad?: boolean | "none";
  /** When false, footer keeps Back but hides Continue (e.g. mic permission). */
  showContinue?: boolean;
  /** When true, top bar shows only Back + title (no progress bar). */
  minimalHeader?: boolean;
  /**
   * Float the top nav over lesson content (no solid bar / bottom rule).
   * Used sparingly (legacy); prefer the simple solid bar.
   */
  overlayHeader?: boolean;
  /** Extra right-side content beyond the default sound + XP chrome. */
  topBarRightAction?: ReactNode;
  /** When true, hide the top progress header (intro owns its own chrome). */
  hideHeader?: boolean;
  /** When false, hide default sound + XP (e.g. arena minimal). Default true. */
  showLessonChrome?: boolean;
  /** Session XP scope — resets when the module changes. */
  moduleId?: string;
  children: ReactNode;
  className?: string;
  /**
   * When true, shell fills its parent instead of the viewport (for admin learner preview).
   * Avoids fixed fullscreen overlay so sidebars stay visible.
   */
  embedded?: boolean;
  /** Passed to TopProgress when embedded (e.g. "Back to editor"). */
  embeddedBackLabel?: string;
  /** Override top back label (e.g. library preview: "Back to lesson"). */
  backLabel?: string;
  footerClassName?: string;
  /** @deprecated Prefer headerTitle. */
  screenTitle?: string;
  /** @deprecated Screen index is not used for the progress bar. */
  currentIndex?: number;
  /** @deprecated Screen total is not used for the progress bar. */
  totalScreens?: number;
}

export function LessonShell({
  progressPercent,
  headerTitle,
  screenTitle,
  onBack,
  onContinue,
  onStepBack,
  continueDisabled,
  continueLabel = "Continue",
  showBackButton = false,
  hideFooter = false,
  flushMainPad = false,
  showContinue = true,
  minimalHeader = false,
  overlayHeader = false,
  topBarRightAction,
  showLessonChrome = true,
  moduleId,
  children,
  className,
  embedded = false,
  embeddedBackLabel,
  backLabel,
  hideHeader = false,
  footerClassName,
}: LessonShellProps) {
  const title = headerTitle ?? screenTitle;
  const countdown = useLessonTopBarTimer();
  const shellRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = shellRef.current;
    if (!root) return;

    const apply = () => {
      const nav = hideHeader
        ? null
        : root.querySelector("[data-hatch-lesson-nav]");
      const footer = hideFooter
        ? null
        : root.querySelector("[data-hatch-lesson-footer]");
      const box = root.getBoundingClientRect();
      const navBox = nav?.getBoundingClientRect();
      const footerBox = footer?.getBoundingClientRect();
      const top = navBox ? navBox.bottom : box.top;
      const bottom = footerBox
        ? Math.max(0, window.innerHeight - footerBox.top)
        : Math.max(0, window.innerHeight - box.bottom);
      const vars: Array<[string, string]> = [
        ["--hatch-coach-panel-left", `${box.left}px`],
        ["--hatch-coach-panel-right", `${Math.max(0, window.innerWidth - box.right)}px`],
        ["--hatch-coach-panel-top", `${top}px`],
        ["--hatch-coach-panel-bottom", `${bottom}px`],
      ];
      for (const [key, value] of vars) {
        root.style.setProperty(key, value);
        document.documentElement.style.setProperty(key, value);
      }
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(root);
    const navEl = root.querySelector("[data-hatch-lesson-nav]");
    const footerEl = root.querySelector("[data-hatch-lesson-footer]");
    if (navEl) ro.observe(navEl);
    if (footerEl) ro.observe(footerEl);
    window.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
      document.documentElement.style.removeProperty("--hatch-coach-panel-left");
      document.documentElement.style.removeProperty("--hatch-coach-panel-right");
      document.documentElement.style.removeProperty("--hatch-coach-panel-top");
      document.documentElement.style.removeProperty("--hatch-coach-panel-bottom");
    };
  }, [hideHeader, hideFooter]);
  const chrome =
    showLessonChrome && !minimalHeader ? (
      <div className="flex items-center gap-2">
        <LessonTopActions moduleId={moduleId} />
        {topBarRightAction}
      </div>
    ) : (
      topBarRightAction
    );

  return (
    <div
      ref={shellRef}
      data-hatch-lesson-shell
      className={cn(
        "flex min-h-0 w-full flex-col bg-[color:var(--bg)]",
        embedded
          ? "relative z-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-[color:var(--line2)] shadow-sm"
          : "fixed inset-0 z-30 h-[100dvh] overflow-hidden",
        className,
      )}
    >
      {!hideHeader ? (
        <TopProgress
          progressPercent={progressPercent}
          countdown={countdown}
          onBack={onBack}
          title={title}
          rightAction={chrome}
          minimal={minimalHeader}
          backLabel={
            backLabel ?? (embedded ? (embeddedBackLabel ?? "Back to editor") : undefined)
          }
          titleMultiline={embedded}
        />
      ) : null}
      <main
        className={cn(
          "hatch-course-screen-flow relative flex min-h-0 flex-col",
          flushMainPad ? "bg-[color:var(--bg)]" : "bg-[color:var(--s1)]",
          embedded
            ? "min-h-[min(520px,calc(100dvh-14rem))] flex-1 overflow-y-auto overflow-x-hidden sn-v3-scrollbar"
            : flushMainPad === true
              ? "min-h-0 flex-1 overflow-hidden"
              : "min-h-0 flex-1 overflow-y-auto overflow-x-hidden",
          !hideFooter && !flushMainPad && "hatch-lesson-main",
          !hideFooter && flushMainPad === true && "hatch-lesson-main-flush",
          !hideFooter && flushMainPad === "none" && "hatch-lesson-main-flush-none",
          overlayHeader && "pt-20 sm:pt-24",
        )}
      >
        {showLessonChrome && !minimalHeader ? <LessonXpToast /> : null}
        {children}
      </main>
      {!hideFooter && (
        <ActionBar
          onContinue={onContinue}
          onBack={onStepBack}
          continueDisabled={continueDisabled}
          continueLabel={continueLabel}
          showBack={showBackButton}
          showContinue={showContinue}
          className={footerClassName}
        />
      )}
    </div>
  );
}
