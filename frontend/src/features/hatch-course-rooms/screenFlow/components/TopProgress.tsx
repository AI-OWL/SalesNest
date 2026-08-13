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
 * Simple lesson top bar:
 * Back to course · progress (n / total + bar) · sound / XP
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

  return (
    <header
      className={cn(
        "grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] items-center gap-2",
        "border-b border-[color:var(--line2)] bg-[color:var(--bg)] px-3 py-2 sm:gap-3 sm:px-5",
        className,
      )}
      aria-label={minimal ? undefined : `Course progress ${pct}%`}
    >
      <div className="flex min-w-0 items-center justify-start">
        <button
          type="button"
          onClick={onBack}
          className={cn(
            "inline-flex max-w-full shrink-0 items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium sm:text-[13px]",
            "text-[color:var(--t3)] transition-colors",
            "hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40",
          )}
        >
          <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{backLabel ?? (minimal ? "Exit arena" : "Courses")}</span>
        </button>
      </div>

      <div className="flex min-w-0 items-center justify-center px-1">
        {title ? (
          <h1
            className={cn(
              "max-w-full text-center text-xs font-medium tracking-[-0.01em] text-[color:var(--t1)] sm:text-[13px]",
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

      <div className="flex min-w-0 items-center justify-end gap-2">
        {!minimal ? (
          <div
            className="flex items-center gap-1.5 sm:gap-2"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${pct}% complete`}
          >
            <span className="text-[11px] font-semibold tabular-nums text-[color:var(--blue)] sm:text-xs">
              {pct}%
            </span>
            <div className="h-1 w-14 overflow-hidden rounded-full bg-[color:var(--s4)] sm:h-1.5 sm:w-[88px]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : null}
        {rightAction ? <div className="flex items-center">{rightAction}</div> : null}
      </div>
    </header>
  );
}
