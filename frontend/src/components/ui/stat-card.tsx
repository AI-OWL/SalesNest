"use client";

import * as React from "react";
import { motion, useSpring, useTransform, animate } from "framer-motion";

import { cn } from "@/lib/utils";

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  value: number;
  icon: React.ReactNode;
  /** Shown below the numeric trend (legacy “delta” row). Omit when using `footnote`. */
  change?: number;
  changeDescription?: string;
  /** Data-backed subtitle; when set, the synthetic +/- trend row is hidden. */
  footnote?: string;
}

const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  ({ title, value, change = 0, changeDescription = "", icon, footnote, className, ...props }, ref) => {
    const trendMode = footnote == null || footnote === "";
    const isPositive = change >= 0;

    const motionValue = useSpring(0, {
      damping: 100,
      stiffness: 100,
    });

    const displayValue = useTransform(motionValue, (latest) =>
      Math.round(latest).toLocaleString(),
    );

    React.useEffect(() => {
      const controls = animate(motionValue, value, {
        duration: 2,
        ease: "easeOut",
      });
      return controls.stop;
    }, [value, motionValue]);

    const ariaLabel = trendMode
      ? `${title}: ${value}%. Trend ${change > 0 ? "+" : ""}${change}% ${changeDescription}.`
      : `${title}: ${value}%. ${footnote}`;

    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col gap-2 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm",
          className,
        )}
        aria-label={ariaLabel}
        role="region"
        {...props}
      >
        <div className="flex items-baseline gap-1">
          <motion.h3 className="text-4xl font-bold tracking-tighter sm:text-5xl">
            {displayValue}
          </motion.h3>
          <span className="text-xl font-semibold text-muted-foreground sm:text-2xl">%</span>
        </div>

        <p className="text-sm text-muted-foreground sm:text-base">{title}</p>

        {trendMode ? (
          <div className="mt-3 flex items-center gap-2 sm:mt-4">
            <span
              className={cn(
                "flex items-center justify-center rounded-full p-1.5",
                isPositive ? "bg-green-500/15" : "bg-red-500/15",
              )}
            >
              {icon}
            </span>
            <p className="text-xs text-muted-foreground sm:text-sm">
              <span
                className={cn(
                  "font-semibold",
                  isPositive
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {isPositive ? "+" : ""}
                {change}%
              </span>
              <span> from {changeDescription}</span>
            </p>
          </div>
        ) : (
          <div className="mt-2 flex gap-3 sm:mt-3">
            <span className="mt-0.5 flex shrink-0 items-start justify-center rounded-full p-1.5 opacity-90 ring-1 ring-border/80">
              {icon}
            </span>
            <p className="text-xs leading-snug text-muted-foreground sm:text-[13px]">{footnote}</p>
          </div>
        )}
      </div>
    );
  },
);

StatCard.displayName = "StatCard";

export { StatCard };
