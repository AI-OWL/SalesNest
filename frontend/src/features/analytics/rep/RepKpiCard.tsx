import type { LucideIcon } from 'lucide-react';
import { StatCard, type StatTone } from '@/components/analytics/ui/StatCard';

/** Rep skill row — same shell as admin analytics KPIs. */
export function RepKpiCard({
  label,
  value,
  change,
  icon,
  onClick,
  selected,
  tone = 'default',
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
  tone?: StatTone;
}) {
  return (
    <StatCard
      title={label}
      value={value}
      hint={change}
      icon={icon}
      tone={tone}
      active={selected}
      onClick={onClick}
    />
  );
}
