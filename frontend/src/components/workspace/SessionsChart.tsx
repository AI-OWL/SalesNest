'use client';

import { cn } from '@/lib/utils';
import { MiniChart } from '@/components/ui/mini-chart';

export type SessionDayDatum = { label: string; this_week: number; last_week: number };

function mondayIndexFromToday(): number {
  const d = new Date().getDay();
  return d === 0 ? 6 : d - 1;
}

export function SessionsChart({ days, fillHeight }: { days: SessionDayDatum[]; fillHeight?: boolean }) {
  const labels = days.length ? days.map((d) => d.label) : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const series = days.length ? days : labels.map((label) => ({ label, this_week: 0, last_week: 0 }));
  const max = Math.max(1, ...series.flatMap((d) => [d.this_week, d.last_week]));
  const todayI = mondayIndexFromToday();

  const chartData = series.map((d) => ({
    label: d.label,
    value: d.this_week,
  }));

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        fillHeight && 'flex h-full min-h-0 flex-col',
      )}
      aria-label="Sessions this week"
    >
      <div
        className={cn(
          'p-4 sm:p-5',
          fillHeight && 'flex min-h-0 flex-1 flex-col justify-center',
        )}
      >
        <MiniChart
          data={chartData}
          maxValue={max}
          valueSuffix=""
          eyebrow="Activity"
          subtitle="Sessions this week"
          emphasisIndex={todayI}
          className="max-w-none border-[color:var(--line2)] bg-[color:var(--s3)]/90 text-[color:var(--t1)] shadow-none [&_.text-muted-foreground]:text-[color:var(--t3)]"
        />
        <p className="mt-3 text-[11px] leading-snug text-[color:var(--t3)]">
          Bars scale to this week’s peak; highlighted day is today (workspace week).
        </p>
      </div>
    </section>
  );
}
