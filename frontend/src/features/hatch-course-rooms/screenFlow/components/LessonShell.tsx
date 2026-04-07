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
}: LessonShellProps) {
  return (
    <div
      className={cn(
        "fixed inset-0 z-30 flex flex-col h-[100dvh] min-h-0 w-full bg-background overflow-hidden",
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
      />
      <main
        className={cn(
          "hatch-course-screen-flow flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden bg-[hsl(var(--hatch-flow-muted)/0.28)]",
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
