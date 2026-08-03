'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { cn } from '@/lib/utils';

export type MiniChartDatum = { label: string; value: number };

export type MiniChartProps = {
  /** Series to plot (e.g. one value per weekday). */
  data: MiniChartDatum[];
  className?: string;
  /** Upper bound for bar height scaling (defaults to max of values, minimum 1). */
  maxValue?: number;
  /** Shown after the hovered value in the header and tooltip (e.g. "%" or ""). */
  valueSuffix?: string;
  /** Small uppercase label next to the pulse dot (default: Activity). */
  eyebrow?: string;
  /** Optional second line under the eyebrow (e.g. chart title). */
  subtitle?: string;
  /** Max bar area height in px (default 96). */
  barAreaHeightPx?: number;
  /** Highlights one bar when nothing is hovered (e.g. “today” on a week strip). */
  emphasisIndex?: number | null;
};

export function MiniChart({
  data,
  className,
  maxValue: maxOverride,
  valueSuffix = '%',
  eyebrow = 'Activity',
  subtitle,
  barAreaHeightPx = 96,
  emphasisIndex = null,
}: MiniChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [displayValue, setDisplayValue] = useState<number | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const safeData = useMemo(
    () => (data.length > 0 ? data : [{ label: '·', value: 0 }]),
    [data],
  );
  const maxValue = Math.max(
    1,
    maxOverride ?? Math.max(...safeData.map((d) => d.value)),
  );

  useEffect(() => {
    if (hoveredIndex !== null) {
      setDisplayValue(safeData[hoveredIndex]!.value);
    }
  }, [hoveredIndex, safeData]);

  const handleContainerEnter = () => setIsHovering(true);
  const handleContainerLeave = () => {
    setIsHovering(false);
    setHoveredIndex(null);
    setTimeout(() => {
      setDisplayValue(null);
    }, 150);
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleContainerEnter}
      onMouseLeave={handleContainerLeave}
      className={cn(
        'group relative flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-foreground/[0.06] bg-foreground/[0.02] p-6 backdrop-blur-sm transition-all duration-500',
        'hover:border-foreground/[0.1] hover:bg-foreground/[0.04]',
        className,
      )}
    >
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{eyebrow}</span>
          </div>
          {subtitle ? (
            <p className="text-[13px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{subtitle}</p>
          ) : null}
        </div>
        <div className="relative flex h-7 items-center">
          <span
            className={cn(
              'text-lg font-semibold tabular-nums transition-all duration-300 ease-out',
              isHovering && displayValue !== null ? 'text-foreground opacity-100' : 'text-muted-foreground opacity-50',
            )}
          >
            {displayValue !== null ? displayValue : ''}
            {valueSuffix ? (
              <span
                className={cn(
                  'ml-0.5 text-xs font-normal text-muted-foreground transition-opacity duration-300',
                  displayValue !== null ? 'opacity-100' : 'opacity-0',
                )}
              >
                {valueSuffix}
              </span>
            ) : null}
          </span>
        </div>
      </div>

      <div className="flex h-24 items-end gap-2">
        {safeData.map((item, index) => {
          const heightPx = (item.value / maxValue) * barAreaHeightPx;
          const isHovered = hoveredIndex === index;
          const isAnyHovered = hoveredIndex !== null;
          const isNeighbor =
            hoveredIndex !== null && (index === hoveredIndex - 1 || index === hoveredIndex + 1);

          return (
            <div
              key={`${item.label}-${index}`}
              className="relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHoveredIndex(index)}
            >
              <div
                className={cn(
                  'w-full origin-bottom cursor-pointer rounded-full transition-all duration-300 ease-out',
                  isHovered
                    ? 'bg-foreground'
                    : isNeighbor
                      ? 'bg-foreground/30'
                      : isAnyHovered
                        ? 'bg-foreground/10'
                        : emphasisIndex === index
                          ? 'bg-primary group-hover:bg-primary/90'
                          : 'bg-foreground/20 group-hover:bg-foreground/25',
                )}
                style={{
                  height: `${Math.max(4, heightPx)}px`,
                  transform: isHovered ? 'scaleX(1.15) scaleY(1.02)' : isNeighbor ? 'scaleX(1.05)' : 'scaleX(1)',
                }}
              />

              <span
                className={cn(
                  'mt-2 text-[10px] font-medium transition-all duration-300',
                  isHovered ? 'text-foreground' : 'text-muted-foreground/60',
                )}
              >
                {item.label.length <= 2 ? item.label : item.label.charAt(0)}
              </span>

              <div
                className={cn(
                  'pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background transition-all duration-200',
                  isHovered ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
                )}
              >
                {item.value}
                {valueSuffix}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-b from-foreground/[0.02] to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
    </div>
  );
}
