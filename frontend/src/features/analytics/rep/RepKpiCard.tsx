import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { repAnalyticsUi } from './repAnalyticsUi';

export function RepKpiCard({
  label,
  value,
  change,
  changeClassName,
  icon: Icon,
  iconShell,
  onClick,
  selected,
}: {
  label: string;
  value: string;
  change: string;
  changeClassName?: string;
  icon: LucideIcon;
  iconShell: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const Wrapper = onClick ? 'button' : 'article';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? selected : undefined}
      className={cn(
        repAnalyticsUi.kpiTile,
        onClick && repAnalyticsUi.interactive,
        onClick && 'w-full text-left',
        selected && 'bg-[color:var(--blue)]/[0.06]',
      )}
    >
      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
            {label}
          </dt>
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              iconShell,
            )}
            aria-hidden
          >
            <Icon className="size-[18px]" strokeWidth={2} />
          </div>
        </div>
        <div className="flex flex-wrap items-baseline gap-2.5">
          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
            {!value.trim() || value.trim() === '—' || value.trim() === '–' || value.trim() === '-'
              ? '0'
              : value}
          </dd>
          <span
            className={cn(
              'inline-flex max-w-full shrink-0 items-center truncate rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
              changeClassName ?? 'text-[color:var(--t2)]',
            )}
          >
            {change}
          </span>
        </div>
      </div>
    </Wrapper>
  );
}
