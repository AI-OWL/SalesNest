import type { LucideIcon } from 'lucide-react';

import { AdminDenseKpi } from '@/components/analytics/ui/AdminDenseKpi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

/** Rep skill row — same shell as workspace analytics KPIs. */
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
    <AdminDenseKpi
      label={label}
      value={value}
      caption={change}
      hint={change}
      icon={icon}
      iconShell={iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
      active={selected}
      onClick={onClick}
    />
  );
}
