"use client";

import type { ReactNode } from "react";
import { TopProgress } from "./TopProgress";
import { ActionBar } from "./ActionBar";
import { LessonTopActions } from "./LessonTopActions";
import { cn } from "@/lib/utils";

export interface LessonShellProps {
  currentIndex: number;
  totalScreens: number;
  screenTitle?: string;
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
  /** When true, top bar shows only Back + title (no step count, no progress bar). */
  minimalHeader?: boolean;
  /**
   * Float the top nav over lesson content (no solid bar / bottom rule).
   * Used sparingly (legacy); prefer the simple solid bar.
   */
  overlayHeader?: boolean;
  /** Extra right-side content beyond the default sound + XP chrome. */
  topBarRightAction?: ReactNode;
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
}

export function LessonShell({
  currentIndex,
  totalScreens,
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
}: LessonShellProps) {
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
      className={cn(
        "flex min-h-0 w-full flex-col bg-[color:var(--bg)]",
        embedded
          ? "relative z-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-[color:var(--line2)] shadow-sm"
          : "fixed inset-0 z-30 h-[100dvh] overflow-hidden",
        className
      )}
    >
      <TopProgress
        current={currentIndex + 1}
        total={totalScreens}
        onBack={onBack}
        title={embedded ? screenTitle : undefined}
        rightAction={chrome}
        minimal={minimalHeader}
        overlay={overlayHeader}
        backLabel={
          backLabel ?? (embedded ? (embeddedBackLabel ?? "Back to editor") : undefined)
        }
        titleMultiline={embedded}
      />
      <main
        className={cn(
          "hatch-course-screen-flow relative flex min-h-0 flex-col",
          flushMainPad ? "bg-[color:var(--bg)]" : "bg-[color:var(--s1)]",
          embedded
            ? "min-h-[min(520px,calc(100dvh-14rem))] flex-1 overflow-y-auto overflow-x-hidden sn-v3-scrollbar"
            : "min-h-0 flex-1 overflow-y-auto overflow-x-hidden",
          !hideFooter && !flushMainPad && "hatch-lesson-main",
          !hideFooter && flushMainPad === true && "hatch-lesson-main-flush",
          !hideFooter && flushMainPad === "none" && "hatch-lesson-main-flush-none",
          overlayHeader && "pt-20 sm:pt-24",
        )}
      >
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
        />
      )}
    </div>
  );
}
