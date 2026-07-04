"use client";

import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export interface ActionBarProps {
  onContinue: () => void;
  onBack?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  showBack?: boolean;
  /** Left-side completion message shown when activity is done, e.g. "// VALUE PROP UNLOCKED" */
  barMsg?: string;
  /** "primary" = red btn (default) | "cyan" = cyan btn */
  variant?: "primary" | "cyan";
  /** When true, tint bar + show compact success hint (no full-width overlay — that covered scroll content). */
  successFlash?: boolean;
  /** When true, tint bar + compact wrong hint */
  failFlash?: boolean;
  className?: string;
}

export function ActionBar({
  onContinue,
  onBack,
  continueDisabled = false,
  continueLabel = "Continue",
  showBack = false,
  barMsg,
  variant = "primary",
  successFlash = false,
  failFlash = false,
  className,
}: ActionBarProps) {
  const isCyan = variant === "cyan";
  const showFail = failFlash && !successFlash;

  return (
    <div
      role="toolbar"
      aria-label="Lesson actions"
      className={cn(
        /* fixed only — do not add relative; it overrides fixed and breaks lesson layout vs hatch-lesson-main */
        "fixed bottom-0 left-0 right-0 z-[100] flex flex-wrap items-center justify-end gap-2 sm:gap-3",
        "min-h-[4.25rem] px-4 sm:px-6 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]",
        "border-t border-[color:var(--line2)] bg-[color:var(--s3)]",
        "shadow-[0_-2px_12px_hsl(var(--foreground)/0.04)]",
        "transition-colors duration-300",
        showFail && "border-[hsl(var(--destructive)/0.35)]",
        className
      )}
    >
      {barMsg && (
        <p className="flex-1 basis-full sm:basis-auto font-jakarta font-bold text-[0.9rem] tracking-[0.04em] text-foreground/90 order-first sm:order-none">
          {barMsg}
        </p>
      )}

      {successFlash && !showFail && (
        <motion.span
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="mr-auto max-w-[min(100%,18rem)] truncate text-sm font-bold text-[color:var(--blue)] sm:max-w-[45%]"
        >
          Correct Continue
        </motion.span>
      )}

      {showFail && (
        <motion.span
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="mr-auto max-w-[min(100%,12rem)] truncate text-sm font-bold text-[color:var(--blue)] sm:max-w-[40%]"
        >
          Wrong
        </motion.span>
      )}

      {showBack && onBack && (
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
      )}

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
            : showFail
            ? "bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))] hover:opacity-90"
            : isCyan
            ? "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] shadow-[0_4px_14px_rgba(79,140,255,0.28)]"
            : "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] shadow-[0_4px_14px_rgba(79,140,255,0.28)]"
        )}
      >
        {continueLabel} →
      </Button>
    </div>
  );
}
