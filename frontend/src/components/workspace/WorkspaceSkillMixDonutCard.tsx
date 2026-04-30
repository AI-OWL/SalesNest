'use client';

import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import type { HorizontalBarDatum } from '@/components/ui/horizontal-bar-big';
import { cn } from '@/lib/utils';

const PALETTE = [
  'hsl(217 91% 56%)',
  'hsl(142 72% 42%)',
  'hsl(38 92% 50%)',
  'hsl(280 65% 58%)',
  'hsl(199 89% 48%)',
  'hsl(0 72% 55%)',
];

export type WorkspaceSkillMixDonutCardProps = {
  chartData: HorizontalBarDatum[];
  className?: string;
};

export function WorkspaceSkillMixDonutCard({ chartData, className }: WorkspaceSkillMixDonutCardProps) {
  const segments = useMemo((): DonutChartSegment[] => {
    return chartData.map((d, i) => ({
      value: Math.max(0, d.data),
      color: PALETTE[i % PALETTE.length]!,
      label: d.key,
    }));
  }, [chartData]);

  const total = useMemo(() => segments.reduce((s, x) => s + x.value, 0), [segments]);
  const [hovered, setHovered] = useState<DonutChartSegment | null>(null);

  const onSegmentHover = useCallback((s: DonutChartSegment | null) => {
    setHovered(s);
  }, []);

  const displayValue = hovered?.value ?? total;
  const displayLabel = hovered?.label ?? 'Team skill mix';
  const displayPct =
    hovered && total > 0 ? Math.round((hovered.value / total) * 100) : total > 0 ? 100 : 0;

  return (
    <section
      aria-label="Skill mix distribution"
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
        className,
      )}
    >
      <div className="shrink-0 border-b border-[color:var(--line)] px-4 py-3 sm:px-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Distribution</p>
        <h2 className="mt-1 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-sm">
          Where reps lean (by dimension)
        </h2>
        <p className="mt-1.5 max-w-[56ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
          Hover a slice or a row — center updates with the same motion as the chart.
        </p>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col items-center gap-4 p-4 sm:p-5"
        onPointerLeave={(e) => {
          const el = e.currentTarget;
          const rt = e.relatedTarget;
          if (rt instanceof Node && el.contains(rt)) return;
          setHovered(null);
        }}
      >
        <DonutChart
          data={segments}
          size={220}
          strokeWidth={26}
          animationDuration={1}
          animationDelayPerSegment={0.06}
          highlightOnHover
          peerHoveredLabel={hovered?.label ?? null}
          onSegmentHover={onSegmentHover}
          centerContent={
            <AnimatePresence mode="wait">
              <motion.div
                key={displayLabel}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.2, ease: 'circOut' }}
                className="flex flex-col items-center justify-center text-center"
              >
                <p className="max-w-[140px] truncate text-[12px] font-medium text-[color:var(--t2)]">{displayLabel}</p>
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                  {Math.round(displayValue)}
                </p>
                {hovered && total > 0 ? (
                  <p className="text-sm font-medium tabular-nums text-[color:var(--t2)]">{displayPct}% of mix</p>
                ) : null}
              </motion.div>
            </AnimatePresence>
          }
        />

        <div className="w-full space-y-0.5 border-t border-[color:var(--line)] pt-4">
          {segments.map((seg, index) => (
            <motion.div
              key={seg.label}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.45 + index * 0.05, duration: 0.35 }}
              className={cn(
                'flex cursor-default items-center justify-between rounded-md px-2 py-2.5 transition-colors duration-200',
                hovered?.label === seg.label && 'bg-[color:var(--s2)]',
              )}
              onPointerEnter={() => setHovered(seg)}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                <span className="truncate text-[13px] font-medium text-[color:var(--t1)]">{seg.label}</span>
              </div>
              <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:color-mix(in_oklab,var(--t2)_35%,var(--t1)_65%)]">
                {seg.value}
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
