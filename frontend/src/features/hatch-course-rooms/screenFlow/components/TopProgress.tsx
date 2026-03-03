"use client";

import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopProgressProps {
  current: number;
  total: number;
  onBack: () => void;
  title?: string;
  /** Optional right-side content (e.g. theme toggle when this is the only nav). */
  rightAction?: React.ReactNode;
  className?: string;
}

export function TopProgress({
  current,
  total,
  onBack,
  title,
  rightAction,
  className,
}: TopProgressProps) {
  const progressPct = total > 0 ? (current / total) * 100 : 0;

  return (
    <header
      className={cn(
        "flex flex-col shrink-0 border-b border-border bg-card/95 backdrop-blur-sm shadow-soft",
        className
      )}
    >
      <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors rounded-lg px-2 py-1.5 -ml-1 hover:bg-muted/50"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to map
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-foreground tabular-nums shrink-0">
            {current} <span className="text-muted-foreground font-normal">/</span> {total}
          </span>
          {title && (
            <span
              className="text-sm text-muted-foreground truncate max-w-[160px] sm:max-w-[220px]"
              title={title}
            >
              {title}
            </span>
          )}
          {rightAction && <div className="shrink-0 ml-1">{rightAction}</div>}
        </div>
      </div>
      <div className="h-1 bg-muted/50 overflow-hidden">
        <div
          className="h-full bg-primary transition-all duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </header>
  );
}
