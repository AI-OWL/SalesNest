import type { LucideIcon } from 'lucide-react';
import type { AnalyticsAccent } from '@/components/analytics/analyticsAccent';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { uiMetricPlaceholder } from '@/lib/ui/uiEmptyDash';
import { REP_ANALYTICS_DELTA_PILL_CLASS, repAnalyticsUi } from './repAnalyticsUi';

export function RepKpiCard({
  label,
  value,
  change,
  changeClassName,
  icon: Icon,
  iconShell: _iconShell,
  onClick,
  selected,
  accent: _accent = 'blue',
}: {
  label: string;
  value: string;
  change: string;
  changeClassName?: string;
  icon: LucideIcon;
  iconShell: string;
  onClick?: () => void;
  selected?: boolean;
  accent?: AnalyticsAccent;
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
        selected && 'border-[color:var(--t3)] dark:border-[color:var(--t3)]',
      )}
    >
      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <dt className="min-w-0 flex-1 text-sn-sm font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
            {label}
          </dt>
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              WORKSPACE_KPI_ICON_SHELL.neutral,
            )}
            aria-hidden
          >
            <Icon className="size-[18px]" strokeWidth={2} />
          </div>
        </div>
        <div className="flex flex-wrap items-baseline gap-2.5">
          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
            {uiMetricPlaceholder(value)}
          </dd>
          <span
            className={cn(
              REP_ANALYTICS_DELTA_PILL_CLASS,
              'max-w-full truncate',
              changeClassName ?? 'text-[color:var(--t2)]',
            )}
          >
            {change}
          </span>
        </div>
        {onClick ? <p className="text-sn-xs font-medium text-[color:var(--blue)]">Open breakdown</p> : null}
      </div>
    </Wrapper>
  );
}
