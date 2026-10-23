"use client";

import * as React from "react";
import { animate, motion, useMotionValue } from "framer-motion";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";

import { MetricDetailPanel, type MetricExplain } from "@/components/ui/metric-detail-panel";
import { cn } from "@/lib/utils";

export type StatCardTone = "up" | "down" | "neutral";

export interface StatCardProps {
  title: string;
  /** Primary metric (animated). */
  value: number;
  /** Unit rendered beside the number. Empty for counts. */
  unit?: "%" | "" | string;
  /**
   * Period-over-period change.
   * - `null` / `undefined`: no comparison data (muted “—” row)
   * - `0`: clean no-change treatment
   * - nonzero: green / red trend
   */
  change?: number | null;
  /** e.g. "previous period" → rendered as "from previous period". */
  changeDescription?: string;
  /** Override trend styling; inferred from `change` when omitted. */
  tone?: StatCardTone;
  /** Optional custom trend glyph; defaults to up/down/neutral lucide icons. */
  icon?: React.ReactNode;
  loading?: boolean;
  /** When set, clicking the card opens the metric explain panel. */
  explain?: MetricExplain;
  className?: string;
  onClick?: () => void;
}

/** Matches the reference card-10 shell: soft border, elevated charcoal surface. */
const SURFACE = cn(
  "rounded-2xl border p-6",
  "border-zinc-200/80 bg-white text-zinc-950 shadow-sm",
  "dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:shadow-none",
);

/** Fixed value-row height so numbers line up across a KPI grid. */
const VALUE_ROW = "flex h-[2.75rem] items-start gap-0.5 sm:h-[3.25rem]";

function resolveTone(change: number | null | undefined, tone?: StatCardTone): StatCardTone {
  if (tone) return tone;
  if (change == null || !Number.isFinite(change) || change === 0) return "neutral";
  return change > 0 ? "up" : "down";
}

function formatChange(change: number, unit: string): string {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) {
    return unit === "%" ? "0%" : "0";
  }
  const abs = Math.abs(rounded).toLocaleString(undefined, {
    maximumFractionDigits: Number.isInteger(rounded) ? 0 : 1,
  });
  const sign = rounded > 0 ? "+" : "−";
  const suffix = unit === "%" ? "%" : "";
  return `${sign}${abs}${suffix}`;
}

function TrendIcon({ tone }: { tone: StatCardTone }) {
  if (tone === "up") {
    return <ArrowUpRight className="size-3.5 stroke-[2.25]" aria-hidden />;
  }
  if (tone === "down") {
    return <ArrowDownRight className="size-3.5 stroke-[2.25]" aria-hidden />;
  }
  return <ArrowRight className="size-3.5 stroke-[2.25]" aria-hidden />;
}

function useAnimatedInt(value: number): React.MutableRefObject<HTMLSpanElement | null> {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const motionValue = useMotionValue(0);

  React.useEffect(() => {
    const unsubscribe = motionValue.on("change", (latest) => {
      if (ref.current) {
        ref.current.textContent = Math.round(latest).toLocaleString();
      }
    });
    return unsubscribe;
  }, [motionValue]);

  React.useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      motionValue.set(value);
      if (ref.current) ref.current.textContent = Math.round(value).toLocaleString();
      return;
    }
    const controls = animate(motionValue, value, {
      duration: 1.4,
      ease: "easeOut",
    });
    return controls.stop;
  }, [value, motionValue]);

  return ref;
}

const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  (
    {
      title,
      value,
      unit = "",
      change,
      changeDescription = "previous period",
      tone: toneProp,
      icon,
      loading = false,
      explain,
      className,
      onClick,
    },
    ref,
  ) => {
    const [detailOpen, setDetailOpen] = React.useState(false);
    const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
    const valueRef = useAnimatedInt(safeValue);
    const hasDelta = change != null && Number.isFinite(change);
    const tone = resolveTone(change, toneProp);
    const isFlat = hasDelta && change === 0;
    const pressable = Boolean(onClick || explain) && !loading;

    const changeLabel = hasDelta ? formatChange(change!, unit) : null;
    const ariaLabel = [
      `${title}: ${safeValue}${unit}`,
      hasDelta
        ? isFlat
          ? `No change from ${changeDescription}`
          : `Change ${changeLabel} from ${changeDescription}`
        : null,
    ]
      .filter(Boolean)
      .join(". ");

    const handleActivate = () => {
      if (onClick) {
        onClick();
        return;
      }
      if (explain) setDetailOpen(true);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!pressable) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleActivate();
      }
    };

    if (loading) {
      return (
        <div
          ref={ref}
          className={cn("flex h-full min-h-[168px] flex-col gap-3", SURFACE, className)}
          aria-busy="true"
        >
          <div className={VALUE_ROW}>
            <span className="h-10 w-24 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <span className="h-4 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <span className="mt-auto h-5 w-44 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
      );
    }

    return (
      <>
        <motion.div
          ref={ref}
          role={pressable ? "button" : "region"}
          tabIndex={pressable ? 0 : undefined}
          aria-label={pressable ? `${ariaLabel}. Open details` : ariaLabel}
          onClick={pressable ? handleActivate : undefined}
          onKeyDown={handleKeyDown}
          whileHover={pressable ? { y: -1 } : undefined}
          className={cn(
            "flex h-full min-h-[168px] min-w-0 flex-col text-left [hyphens:none]",
            SURFACE,
            "transition-[border-color,box-shadow,transform] duration-200",
            "hover:border-zinc-300 hover:shadow-md dark:hover:border-zinc-700 dark:hover:shadow-none",
            pressable &&
              "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950",
            className,
          )}
        >
          {/* 1 — Primary value: large digits + smaller unit, top-aligned like the reference */}
          <div className={VALUE_ROW}>
            <span
              ref={valueRef}
              className={cn(
                "text-[2.5rem] font-bold leading-none tracking-tight sm:text-[2.75rem]",
                "text-zinc-950 dark:text-white",
                "tabular-nums [font-variant-numeric:tabular-nums]",
              )}
            >
              {Math.round(safeValue).toLocaleString()}
            </span>
            {unit ? (
              <span
                className={cn(
                  "mt-1 text-[1.35rem] font-semibold leading-none tracking-tight sm:mt-1.5 sm:text-[1.5rem]",
                  "text-zinc-400 dark:text-zinc-500",
                )}
              >
                {unit}
              </span>
            ) : null}
          </div>

          {/* 2 — Label */}
          <p
            className={cn(
              "mt-2.5 min-h-[2.5rem] text-[0.9375rem] font-normal leading-snug tracking-normal",
              "text-zinc-500 dark:text-zinc-400",
            )}
          >
            {title}
          </p>

          {/* 3 — Trend row (always reserved so cards align) */}
          <div className="mt-auto flex min-h-[1.75rem] items-center gap-2.5 pt-4">
            {hasDelta ? (
              <>
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full",
                    tone === "up" && "bg-emerald-500/15 text-emerald-500",
                    tone === "down" && "bg-red-500/15 text-red-500",
                    tone === "neutral" && "bg-orange-500/15 text-orange-400",
                  )}
                >
                  {icon ?? <TrendIcon tone={tone} />}
                </span>
                <p className="min-w-0 text-[0.8125rem] leading-snug tracking-normal sm:text-sm">
                  <span
                    className={cn(
                      "font-semibold tabular-nums [font-variant-numeric:tabular-nums]",
                      tone === "up" && "text-emerald-500",
                      tone === "down" && "text-red-500",
                      tone === "neutral" && "text-orange-400",
                    )}
                  >
                    {isFlat ? (unit === "%" ? "0%" : "No change") : changeLabel}
                  </span>
                  {changeDescription ? (
                    <span
                      className={cn(
                        tone === "neutral"
                          ? "text-orange-400/80"
                          : "text-zinc-400 dark:text-zinc-500",
                      )}
                    >
                      {" "}
                      from {changeDescription}
                    </span>
                  ) : null}
                </p>
              </>
            ) : (
              <>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-400">
                  <ArrowRight className="size-3.5 stroke-[2.25]" aria-hidden />
                </span>
                <p className="min-w-0 text-[0.8125rem] leading-snug text-orange-400/90 sm:text-sm">
                  No comparison yet
                </p>
              </>
            )}
          </div>
        </motion.div>

        {explain ? (
          <MetricDetailPanel
            open={detailOpen}
            onOpenChange={setDetailOpen}
            title={title}
            value={`${Math.round(safeValue).toLocaleString()}${unit}`}
            deltaDisplay={
              hasDelta
                ? isFlat
                  ? unit === "%"
                    ? "0%"
                    : "No change"
                  : (changeLabel ?? undefined)
                : undefined
            }
            tone={tone}
            explain={explain}
          />
        ) : null}
      </>
    );
  },
);

StatCard.displayName = "StatCard";

export { StatCard };
