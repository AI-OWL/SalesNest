'use client';

import { ProgressBar, ToneChip, type AnalyticsTone } from '@/components/analytics/analyticsUi';
import { PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';

export function CostFact({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className={cn('text-[12px]', PR.faint)}>{label}</p>
      <p className={cn('mt-1 text-[14px] font-medium tracking-[-0.01em]', PR.text)}>{value}</p>
    </div>
  );
}

export function CostMeter({
  label,
  value,
  pct,
  tone = 'info',
  note,
}: {
  label: string;
  value: string;
  pct: number | null;
  tone?: AnalyticsTone;
  note: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className={cn('text-[13px]', PR.dim)}>{label}</p>
        <p className={cn('text-[13px] font-semibold tabular-nums', PR.text)}>{value}</p>
      </div>
      <ProgressBar
        className="mt-2"
        size="sm"
        value={pct ?? 0}
        tone={pct == null ? 'neutral' : tone}
      />
      <p className={cn('mt-1.5 text-[12px]', PR.faint)}>{note}</p>
    </div>
  );
}

export function CostBar({
  label,
  value,
  pct,
  tone = 'info',
}: {
  label: string;
  value: string;
  pct: number;
  tone?: AnalyticsTone;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,108px)_1fr_auto] items-center gap-3">
      <p className={cn('truncate text-[13px]', PR.dim)}>{label}</p>
      <ProgressBar size="sm" value={pct} tone={tone} />
      <p className={cn('min-w-[52px] text-right text-[13px] font-semibold tabular-nums', PR.text)}>
        {value}
      </p>
    </div>
  );
}

export function StatusChip({ status }: { status: string }) {
  const tone: AnalyticsTone =
    status === 'published' ? 'green' : status === 'archived' ? 'neutral' : 'amber';
  return (
    <ToneChip tone={tone} className="capitalize">
      {status}
    </ToneChip>
  );
}
