'use client';

import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ActionBarProps {
  onContinue: () => void;
  onBack?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  showBack?: boolean;
  /** When false, hide the Continue CTA (e.g. mic permission gate). */
  showContinue?: boolean;
  /** Left-side completion message shown when activity is done, e.g. "// VALUE PROP UNLOCKED" */
  barMsg?: string;
  /** "primary" | "cyan" — both use the standard blue continue button. */
  variant?: "primary" | "cyan";
  className?: string;
}

export function ActionBar({
  onContinue,
  onBack,
  continueDisabled = false,
  continueLabel = "Continue",
  showBack = false,
  showContinue = true,
  barMsg,
  className,
}: ActionBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Lesson actions"
      data-hatch-lesson-footer
      className={cn(
        /* fixed only — do not add relative; it overrides fixed and breaks lesson layout vs hatch-lesson-main */
        "fixed bottom-0 left-0 right-0 z-[100] flex flex-wrap items-center gap-2 sm:gap-3",
        /* Extra left padding clears Nestor; extra right padding clears the tutor dock. */
        "min-h-[4.25rem] pl-[5.5rem] pr-[5.5rem] sm:pl-24 sm:pr-24 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]",
        "border-t border-[color:var(--line2)] bg-[color:var(--s3)]",
        "shadow-[0_-2px_12px_hsl(var(--foreground)/0.04)]",
        className
      )}
    >
      {showBack && onBack ? (
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          className={cn(
            "h-10 px-4 rounded-lg gap-1.5 shrink-0",
            "font-jakarta font-semibold text-[0.875rem] tracking-[0.04em] normal-case",
            "text-muted-foreground hover:text-foreground hover:bg-muted/60",
            "transition-colors duration-150"
          )}
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </Button>
      ) : null}

      {barMsg && (
        <p className="flex-1 basis-full sm:basis-auto font-jakarta font-bold text-[0.9rem] tracking-[0.04em] text-foreground/90 sm:order-none">
          {barMsg}
        </p>
      )}

      {showContinue ? (
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
          <Button
            type="button"
            onClick={onContinue}
            disabled={continueDisabled}
            className={cn(
              "h-10 px-5 rounded-lg gap-2 min-w-[120px] shrink-0",
              "font-jakarta font-bold text-[0.875rem] tracking-[0.04em] normal-case",
              "inline-flex items-center justify-center",
              "transition-all duration-150",
              continueDisabled
                ? "cursor-not-allowed bg-[color:var(--s4)] text-[color:var(--t3)]"
                : "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] shadow-[0_4px_14px_rgba(79,140,255,0.28)]"
            )}
          >
            {continueLabel} →
          </Button>
        </div>
      ) : null}
    </div>
  );
}
