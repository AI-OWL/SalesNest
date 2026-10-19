'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CountUp } from '@/components/analytics/ui/CountUp';
import { ANALYTICS_CARD_HOVER, ANALYTICS_SECONDARY } from '@/components/analytics/ui/motion';

function Ring({ value }: { value: number }) {
  const radius = 22;
  const circ = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, value));
  const offset = circ * (1 - pct / 100);
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0" aria-hidden>
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="color-mix(in oklab, var(--blue) 16%, transparent)"
        strokeWidth="5"
      />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="var(--blue)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 32 32)"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        className="fill-[color:var(--t1)] text-[11px] font-semibold"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {Math.round(pct)}%
      </text>
    </svg>
  );
}

export function HeroStatCard({
  title,
  value,
  status,
  progress,
  icon: Icon,
  active = false,
  onClick,
  className,
}: {
  title: string;
  value: string;
  status: string;
  progress: number;
  icon?: LucideIcon;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        ANALYTICS_CARD_HOVER,
        'relative flex h-full min-h-[168px] min-w-0 flex-col overflow-hidden rounded-[14px] border p-5 text-left sm:p-6',
        'border-[color:color-mix(in_oklab,var(--blue)_32%,var(--line2))]',
        'bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_14%,var(--s1)),var(--s1)_62%)]',
        'shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_16%,transparent),0_16px_40px_-28px_color-mix(in_oklab,var(--blue)_70%,transparent)]',
        'dark:bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_22%,var(--s3)),var(--s3)_64%)]',
        active && 'ring-2 ring-[color:var(--blue)]/30',
        onClick && 'cursor-pointer',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">{title}</p>
        {Icon ? (
          <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_28%,transparent)]">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <CountUp value={value} className="text-[2.35rem] font-semibold leading-none tracking-[-0.045em] text-[color:var(--t1)]" />
          <p className={cn('mt-2 text-sn-sm leading-relaxed', ANALYTICS_SECONDARY)}>{status}</p>
        </div>
        <Ring value={progress} />
      </div>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--line2))]">
        <div
          className="h-full rounded-full bg-[color:var(--blue)]"
          style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
        />
      </div>
    </Comp>
  );
}
