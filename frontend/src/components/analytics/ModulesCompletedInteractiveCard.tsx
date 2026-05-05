'use client';

import { cn } from '@/lib/utils';
import {
  ModulesCompletedDualLineChart,
  type ModulesCompletedPoint,
} from '@/components/analytics/ModulesCompletedDualLineChart';

type TimeframeId = '7d' | '30d' | '90d';

const TF_SEGMENTS: { id: TimeframeId; short: string }[] = [
  { id: '7d', short: '7D' },
  { id: '30d', short: '30D' },
  { id: '90d', short: '90D' },
];

type Props = {
  className?: string;
  surfaceClassName: string;
  title: string;
  timeframe: TimeframeId;
  onTimeframeChange: (id: TimeframeId) => void;
  timeframeSubtitle: string;
  points: ModulesCompletedPoint[];
  primaryLabel: string;
  secondaryLabel: string;
  helperText: string;
};

export function ModulesCompletedInteractiveCard({
  className,
  surfaceClassName,
  title,
  timeframe,
  onTimeframeChange,
  timeframeSubtitle,
  points,
  primaryLabel,
  secondaryLabel,
  helperText,
}: Props) {
  return (
    <div className={cn(surfaceClassName, 'px-5 pb-5 pt-6 sm:px-6', className)}>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 className="text-[15px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
            {title}
          </h2>
          <p className="text-[12px] leading-snug text-[color:var(--t2)]">{timeframeSubtitle}</p>
        </div>

        <div
          role="group"
          aria-label="Chart timeframe"
          className="inline-flex w-full shrink-0 justify-end rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:w-auto"
        >
          {TF_SEGMENTS.map((t) => {
            const active = timeframe === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTimeframeChange(t.id)}
                className={cn(
                  'h-8 min-w-[2.75rem] rounded-[8px] px-2.5 text-[12px] font-semibold tracking-[-0.02em] transition-[color,background,box-shadow] duration-200',
                  active
                    ? 'bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.35)] ring-1 ring-[color:color-mix(in_oklab,white_10%,var(--line2))]'
                    : 'text-[color:var(--t2)] hover:bg-white/[0.05] hover:text-[color:var(--t1)]',
                )}
              >
                {t.short}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-[280px] w-full pb-1">
        <ModulesCompletedDualLineChart
          key={`${timeframe}-${primaryLabel}`}
          points={points}
          primaryLabel={primaryLabel}
          secondaryLabel={secondaryLabel}
          helperText={helperText}
        />
      </div>
    </div>
  );
}
