"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopProgressProps {
  /**
   * Real completion 0–100 from course/module work (completed lessons / total).
   * Never invent a number — callers must pass measured progress.
   */
  progressPercent: number;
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
  /** Override back button label (default: "Courses"). */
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
 * Back · title · sound / XP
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
}: TopProgressProps) {
  const pct = clampPct(progressPercent);
  void overlay;
  const rawLabel = backLabel ?? (minimal ? "Exit" : "Back");
  // Keep the bar short — long "Back to course" labels belong in aria, not chrome.
  const label =
    /back to (course|lesson|editor|map)/i.test(rawLabel) ? "Back" : rawLabel;

  return (
    <header
      data-hatch-lesson-nav
      className={cn("relative z-[50] shrink-0 bg-[color:var(--bg)]", className)}
      aria-label={minimal ? undefined : `Course progress ${pct}%`}
    >
      <div className="flex items-center gap-4 px-4 py-3.5 sm:gap-6 sm:px-6 sm:py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label={rawLabel}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-md py-1 pl-0.5 pr-1.5",
            "text-[13px] font-medium text-[color:var(--t3)] transition-colors",
            "hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40",
          )}
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="hidden sm:inline">{label}</span>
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
          className="h-[2px] w-full bg-[color:var(--s3)]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${pct}% complete`}
        >
          <div
            className="h-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <div className="h-px w-full bg-[color:var(--line2)]" aria-hidden />
      )}
    </header>
  );
}
