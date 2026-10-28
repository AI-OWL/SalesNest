import type { LucideIcon } from 'lucide-react';

import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';

/** Rep KPI tile — same card as the admin overview Key metrics. */
export function RepKpiCard({
  label,
  value,
  change,
  icon,
  iconShell,
  onClick,
  selected,
}: {
  label: string;
  value: string;
  change: string;
  icon: LucideIcon;
  iconShell?: string;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
  accent?: string;
  changeClassName?: string;
  tone?: string;
}) {
  return (
    <WorkspaceKpiStatisticCard
      title={label}
      valueDisplay={value}
      priorDisplay={change}
      headerIcon={icon}
      headerIconShellClassName={iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
      selected={selected}
      onClick={onClick}
    />
  );
}
