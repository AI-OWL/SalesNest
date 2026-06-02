"use client";

import type { ReactNode } from "react";
import { TopProgress } from "./TopProgress";
import { ActionBar } from "./ActionBar";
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
  /** When true, show success state on footer (green bar + celebration). */
  successFlash?: boolean;
  /** When true, show fail state on footer (red bar + Wrong). */
  failFlash?: boolean;
  /** When true, top bar shows only Back + title (no step count, no progress bar). */
  minimalHeader?: boolean;
  /** Optional right-side content for the top bar (e.g. theme toggle). */
  topBarRightAction?: ReactNode;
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
  successFlash = false,
  failFlash = false,
  minimalHeader = false,
  topBarRightAction,
  children,
  className,
  embedded = false,
  embeddedBackLabel,
  backLabel,
}: LessonShellProps) {
  return (
    <div
      className={cn(
        "flex min-h-0 w-full flex-col overflow-hidden bg-[color:var(--bg)]",
        embedded
          ? "relative z-0 h-full max-h-full rounded-xl border border-[color:var(--line2)] shadow-sm"
          : "fixed inset-0 z-30 h-[100dvh]",
        className
      )}
    >
      <TopProgress
        current={currentIndex + 1}
        total={totalScreens}
        onBack={onBack}
        title={screenTitle}
        rightAction={topBarRightAction}
        minimal={minimalHeader}
        backLabel={
          backLabel ?? (embedded ? (embeddedBackLabel ?? "Back to editor") : undefined)
        }
        titleMultiline={embedded}
      />
      <main
        className={cn(
          "hatch-course-screen-flow flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden bg-[color:var(--s1)]",
          embedded && "sn-scrollbar-none",
          !hideFooter && "hatch-lesson-main"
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
          successFlash={successFlash}
          failFlash={failFlash}
        />
      )}
    </div>
  );
}
