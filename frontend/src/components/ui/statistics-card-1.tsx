'use client';

import { cn } from '@/lib/utils';

export interface StatisticCardProps {
  title: string;
  value: string;
  lastMonthValue?: string;
  delta?: number | null;
  /** @deprecated Workspace cards ignore tone (Section 8 — semantic delta only). */
  tone?: 'teal' | 'amber' | 'blue' | 'emerald';
  suffix?: string;
  className?: string;
}

export function StatisticsCard1({
  title,
  value,
  delta,
  suffix,
  className,
}: StatisticCardProps) {
  const isPositive = (delta ?? 0) >= 0;
  const hasDelta = typeof delta === 'number';

  return (
    <div
      className={cn('border border-[color:var(--line)] bg-[var(--s2)]', className)}
      style={{ borderRadius: 'var(--r-lg)', padding: '14px 16px' }}
    >
      <p
        className="mb-2"
        style={{ fontSize: '11px', fontWeight: 400, letterSpacing: '-0.01em', color: 'var(--t3)' }}
      >
        {title}
      </p>
      <div className="flex flex-wrap items-baseline gap-x-1" style={{ lineHeight: 1 }}>
        <span style={{ fontSize: '26px', fontWeight: 700, letterSpacing: '-0.04em', color: 'var(--t1)' }}>
          {value}
        </span>
        {suffix ? (
          <span style={{ fontSize: '14px', fontWeight: 300, color: 'var(--t3)' }}>{suffix}</span>
        ) : null}
      </div>
      {hasDelta ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className="inline-block font-semibold"
            style={{
              fontSize: '10px',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '4px',
              background: isPositive ? 'var(--gt)' : 'var(--rt)',
              color: isPositive ? 'var(--g)' : 'var(--r)',
            }}
          >
            {isPositive ? '+' : '−'}
            {Math.abs(delta as number).toFixed(1)}%
          </span>
          <span style={{ fontSize: '10px', color: 'var(--t3)' }}>vs last month</span>
        </div>
      ) : null}
    </div>
  );
}

export const Component = StatisticsCard1;
