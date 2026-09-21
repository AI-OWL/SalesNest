"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopProgressProps {
  /**
   * Real completion 0–100 from course/module work (completed lessons / total).
   * Never invent a number — callers must pass measured progress.
   */
  progressPercent: number;
  /**
   * When set, the hairline becomes a countdown (pre-assessment only).
   * Other screens keep the normal completion bar.
   */
  countdown?: { runId: string; seconds: number } | null;
  onBack: () => void;
  /** Module / lesson headline (e.g. "Module 1 — Introduction & Risk Landscape"). */
  title?: string;
  /** Optional right-side content (e.g. theme toggle). */
  rightAction?: ReactNode;
  /** When true, hide progress bar — immersive mode (e.g. arena). */
  minimal?: boolean;
  /**
   * Float over lesson content — transparent / soft fade, no solid bar or bottom rule.
   */
  overlay?: boolean;
  className?: string;
  /** Override close button aria-label (default: "Back"). */
  backLabel?: string;
  /** When true, title wraps instead of truncating. */
  titleMultiline?: boolean;
  /**
   * @deprecated Screen-step counters are not shown; kept optional for call-site compatibility.
   */
  current?: number;
  /**
   * @deprecated Screen-step counters are not shown; kept optional for call-site compatibility.
   */
  total?: number;
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/**
 * Calm lesson top bar:
 * Close (X) · title · sound / XP
 * Thin progress hairline underneath (no inline % + bar cluster).
 */
export function TopProgress({
  progressPercent,
  onBack,
  title,
  rightAction,
  minimal = false,
  overlay = false,
  className,
  backLabel,
  titleMultiline = false,
  countdown = null,
}: TopProgressProps) {
  const pct = clampPct(progressPercent);
  void overlay;
  const closeLabel = backLabel ?? (minimal ? "Exit" : "Back");
  const timed = Boolean(countdown?.runId);

  return (
    <header
      data-hatch-lesson-nav
      className={cn("relative z-[50] shrink-0 bg-[color:var(--bg)]", className)}
      aria-label={
        timed
          ? "Time remaining for this question"
          : minimal
            ? undefined
            : `Course progress ${pct}%`
      }
    >
      <div className="flex items-center gap-4 px-4 py-3.5 sm:gap-6 sm:px-6 sm:py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label={closeLabel}
          title={closeLabel}
          className={cn(
            "inline-flex size-9 shrink-0 items-center justify-center rounded-full",
            "text-[color:var(--t3)] transition-colors",
            "hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40",
          )}
        >
          <X className="size-5" strokeWidth={2} aria-hidden />
        </button>

        <div className="min-w-0 flex-1 px-3 sm:px-8">
          {title ? (
            <h1
              className={cn(
                "mx-auto max-w-[36rem] text-center text-[13px] font-medium tracking-[-0.01em] text-[color:var(--t1)] sm:text-sm",
                titleMultiline
                  ? "break-words leading-snug line-clamp-2"
                  : "truncate leading-tight",
              )}
              title={title}
            >
              {title}
            </h1>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1.5">
          {rightAction}
        </div>
      </div>

      {!minimal ? (
        <div
          className="h-[2px] w-full overflow-hidden bg-[color:var(--s3)]"
          role="progressbar"
          aria-valuenow={timed ? undefined : pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={timed ? "Time remaining" : `${pct}% complete`}
        >
          {timed && countdown ? (
            <div
              key={countdown.runId}
              className="h-full origin-left bg-[color:var(--blue)]"
              style={{
                animation: `hatch-question-countdown ${countdown.seconds}s linear forwards`,
              }}
            />
          ) : (
            <div
              className="h-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          )}
        </div>
      ) : (
        <div className="h-px w-full bg-[color:var(--line2)]" aria-hidden />
      )}
    </header>
  );
}
