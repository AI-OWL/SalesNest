'use client';

import { useCallback, useMemo, useState } from 'react';
import { OwnerKpiPanel } from '@/features/owner-portfolio/OwnerKpiPanel';
import { ownerPanelFriendlyText, shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';

export type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';

export function useOwnerKpiDrawer<T extends string>() {
  const [kind, setKind] = useState<T | null>(null);
  const toggle = useCallback((next: T) => {
    setKind((cur) => (cur === next ? null : next));
  }, []);
  const clear = useCallback(() => setKind(null), []);
  return { kind, toggle, clear };
}

function pruneRedundantStats(stats: OwnerKpiStat[], hero?: string): OwnerKpiStat[] {
  if (!hero?.trim() || stats.length <= 1) return stats;
  const h = hero.trim();
  return stats.filter((s) => s.value.trim() !== h);
}

export function OwnerKpiBreakdownDrawer({
  open,
  onClose,
  title,
  subtitle,
  value,
  why,
  stats,
  groups,
  items,
  listTitle = 'Included',
  empty = 'Nothing in this bucket right now.',
  footer,
  wide,
  onItemSelect,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  value?: string;
  why?: string;
  stats?: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  listTitle?: string;
  items?: OwnerKpiListItem[];
  empty?: string;
  footer?: string;
  wide?: boolean;
  onItemSelect?: (item: OwnerKpiListItem) => void;
}) {
  const displayValue = useMemo(() => {
    if (value != null && value !== '') return value;
    if (groups?.length) return undefined;
    const itemCount = items?.length ?? 0;
    if (itemCount > 0 && !stats?.length) return String(itemCount);
    if (stats?.length && itemCount === 0) return stats[0].value;
    return undefined;
  }, [value, groups, items?.length, stats]);

  const panelStats = useMemo(
    () => pruneRedundantStats(stats ?? [], displayValue),
    [stats, displayValue],
  );

  const lede = useMemo(() => {
    const parts = [subtitle, why].map((p) => (p ?? '').trim()).filter(Boolean);
    if (parts.length === 0) return '';
    return shortOwnerCopy(parts.join('. '), 88);
  }, [subtitle, why]);

  const action = footer?.trim()
    ? shortOwnerCopy(footer.replace(/^Next:\s*/i, ''), 100)
    : undefined;

  return (
    <OwnerKpiPanel
      open={open}
      onClose={onClose}
      title={ownerPanelFriendlyText(title)}
      value={displayValue}
      lede={lede}
      stats={panelStats}
      groups={groups}
      items={items}
      listTitle={listTitle}
      empty={empty}
      action={action}
      wide={wide}
      onItemSelect={onItemSelect}
    />
  );
}
