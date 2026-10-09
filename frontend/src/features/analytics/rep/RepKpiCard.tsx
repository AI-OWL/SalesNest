import type { LucideIcon } from 'lucide-react';
import type { AnalyticsAccent } from '@/components/analytics/analyticsAccent';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { cn } from '@/lib/utils';

export function RepKpiCard({
  label,
  value,
  change,
  changeClassName,
  icon,
  iconShell,
  className,
  onClick,
  selected,
  accent = 'blue',
}: {
  label: string;
  value: string;
  change: string;
  changeClassName?: string;
  icon: LucideIcon;
  iconShell?: string;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
  accent?: AnalyticsAccent;
}) {
  return (
    <WorkspaceKpiStatisticCard
      title={label}
      valueDisplay={value}
      priorDisplay={change}
      priorMuted={!changeClassName}
      priorClassName={cn(changeClassName, changeClassName && '[&_span]:text-inherit')}
      headerIcon={icon}
      headerIconShellClassName={iconShell}
      className={className}
      accent={accent}
      selected={selected}
      onClick={onClick}
      ariaLabel={onClick ? `${label}: ${value}. Open the breakdown.` : undefined}
    />
  );
}
