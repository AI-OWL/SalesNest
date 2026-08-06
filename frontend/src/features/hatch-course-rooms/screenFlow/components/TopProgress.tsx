"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopProgressProps {
  current: number;
  total: number;
  onBack: () => void;
  /** Optional title — only for admin/minimal contexts; learner chrome omits it. */
  title?: string;
  /** Optional right-side content (sound + XP, etc.). */
  rightAction?: ReactNode;
  /** When true, hide step count and progress bar — immersive mode (e.g. arena). */
  minimal?: boolean;
  /**
   * Float over lesson content — transparent / soft fade, no solid bar or bottom rule.
   */
  overlay?: boolean;
  className?: string;
  /** Override back button label (e.g. admin embedded preview: "Back to editor"). */
  backLabel?: string;
  /** When true, screen title wraps (up to 2 lines) instead of truncating — e.g. admin embedded preview. */
  titleMultiline?: boolean;
}

/**
 * Simple lesson top bar:
 * Back to course · progress (n / total + bar) · sound / XP
 */
export function TopProgress({
  current,
  total,
  onBack,
  title,
  rightAction,
  minimal = false,
  overlay = false,
  className,
  backLabel,
  titleMultiline = false,
}: TopProgressProps) {
  const progressPct = total > 0 ? (current / total) * 100 : 0;
  const showProgress = !minimal && !overlay;

  return (
    <header
      className={cn(
        "flex flex-col shrink-0",
        overlay
          ? "pointer-events-none absolute inset-x-0 top-0 z-40 border-0 bg-gradient-to-b from-[color:var(--bg)]/85 via-[color:var(--bg)]/35 to-transparent shadow-none"
          : "border-b border-[color:var(--line2)] bg-[color:var(--s1)]",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-auto flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5",
          titleMultiline && title && !showProgress ? "items-start" : "items-center",
        )}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1.5 -ml-1 text-sm font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)]/80 hover:text-[color:var(--blue)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">
            {backLabel ?? (minimal ? "Exit arena" : "Back to course")}
          </span>
          <span className="sm:hidden">Back</span>
        </button>

        {showProgress ? (
          <div className="mx-auto flex min-w-0 max-w-[14rem] flex-1 flex-col items-center gap-1.5 sm:max-w-xs">
            <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t2)]">
              <span className="text-[color:var(--t1)]">{current}</span>
              <span className="mx-1 font-normal text-[color:var(--t2)]">/</span>
              {total}
            </span>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[color:var(--s2)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-300 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : title ? (
          <span
            className={cn(
              "min-w-0 flex-1 text-sm font-medium text-[color:var(--t1)]",
              titleMultiline
                ? "break-words leading-snug line-clamp-2 sm:line-clamp-3"
                : "truncate text-right",
            )}
            title={titleMultiline ? undefined : title}
          >
            {title}
          </span>
        ) : (
          <div className="min-w-0 flex-1" />
        )}

        {rightAction ? (
          <div className="flex shrink-0 items-center gap-2">{rightAction}</div>
        ) : null}
      </div>
    </header>
  );
}
