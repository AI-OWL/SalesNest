"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopProgressProps {
  current: number;
  total: number;
  onBack: () => void;
  title?: string;
  /** Optional right-side content (e.g. theme toggle when this is the only nav). */
  rightAction?: ReactNode;
  /** When true, hide step count and progress bar , immersive mode (e.g. arena). */
  minimal?: boolean;
  className?: string;
  /** Override back button label (e.g. admin embedded preview: "Back to editor"). */
  backLabel?: string;
  /** When true, screen title wraps (up to 2 lines) instead of truncating , e.g. admin embedded preview. */
  titleMultiline?: boolean;
}

export function TopProgress({
  current,
  total,
  onBack,
  title,
  rightAction,
  minimal = false,
  className,
  backLabel,
  titleMultiline = false,
}: TopProgressProps) {
  const progressPct = total > 0 ? (current / total) * 100 : 0;

  return (
    <header
      className={cn(
        "flex flex-col shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s1)] shadow-soft",
        minimal && "py-3",
        className
      )}
    >
      <div
        className={cn(
          "flex justify-between gap-3 px-5 sm:px-6 py-4 sm:gap-4",
          titleMultiline ? "items-start" : "items-center",
        )}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 -ml-1 text-sm font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
        >
          <ArrowLeft className="w-4 h-4" />
          {backLabel ?? (minimal ? "Exit arena" : "Back to map")}
        </button>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 justify-end">
          {!minimal && (
            <span className="text-sm font-medium text-foreground tabular-nums shrink-0">
              {current} <span className="text-muted-foreground font-normal">/</span> {total}
            </span>
          )}
          {title && (
            <span
              className={cn(
                "text-sm text-right",
                titleMultiline
                  ? cn(
                      "min-w-0 flex-1 text-foreground font-medium break-words leading-snug line-clamp-2 sm:line-clamp-3 sm:max-w-md",
                      minimal && "sm:max-w-lg",
                    )
                  : cn(
                      "truncate",
                      minimal
                        ? "text-foreground font-medium max-w-[200px] sm:max-w-[280px]"
                        : "text-muted-foreground max-w-[160px] sm:max-w-[220px]",
                    ),
              )}
              title={titleMultiline ? undefined : title}
            >
              {title}
            </span>
          )}
          {rightAction && <div className="shrink-0 ml-1 flex items-center">{rightAction}</div>}
        </div>
      </div>
      {!minimal && (
        <div className="h-1 overflow-hidden bg-[color:var(--s2)]">
          <div
            className="h-full bg-[color:var(--blue)] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
    </header>
  );
}
