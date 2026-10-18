'use client';

import { useCallback, useMemo, useState } from 'react';
import { OwnerKpiPanel } from '@/features/owner-portfolio/OwnerKpiPanel';
import {
  OWNER_KPI_DRAWER_EMPTY,
  OWNER_KPI_DRAWER_PAGE_SIZE,
  ownerKpiInferRamp,
  ownerKpiNormalizeBullets,
  ownerKpiPeopleFromItems,
  ownerKpiStatsToChart,
} from '@/features/owner-portfolio/ownerKpiDrawerHelpers';
import { ownerPanelFriendlyText } from '@/features/owner-portfolio/ownerPanelShort';
import type {
  OwnerKpiChartBar,
  OwnerKpiGroup,
  OwnerKpiListItem,
  OwnerKpiPeopleFocus,
  OwnerKpiStat,
} from '@/features/owner-portfolio/ownerKpiTypes';

export type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';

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
  ramp,
  stats,
  chart,
  people,
  groups,
  items,
  listTitle = 'Included',
  empty = OWNER_KPI_DRAWER_EMPTY,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  value?: string;
  why?: string;
  ramp?: string | string[];
  stats?: OwnerKpiStat[];
  chart?: OwnerKpiChartBar[];
  people?: OwnerKpiPeopleFocus;
  groups?: OwnerKpiGroup[];
  listTitle?: string;
  items?: OwnerKpiListItem[];
  empty?: string;
  footer?: string;
  wide?: boolean;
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

  const whyText = useMemo(() => {
    const w = (why ?? '').trim();
    return w ? ownerPanelFriendlyText(w) : '';
  }, [why]);

  const scope = useMemo(() => {
    const s = (subtitle ?? '').trim();
    return s ? ownerPanelFriendlyText(s) : undefined;
  }, [subtitle]);

  const nextPlan = footer?.trim()
    ? ownerPanelFriendlyText(footer.replace(/^Next:\s*/i, ''))
    : '';

  const rampBullets = useMemo(() => {
    const explicit = ownerKpiNormalizeBullets(ramp);
    if (explicit.length > 0) return explicit;
    return ownerKpiInferRamp({
      footer: footer ?? '',
      stats: panelStats,
      items: items ?? groups?.flatMap((g) => g.items),
    });
  }, [ramp, footer, panelStats, items, groups]);

  const chartData = useMemo(() => {
    if (chart?.length) return chart;
    return ownerKpiStatsToChart(panelStats);
  }, [chart, panelStats]);

  const peopleFocus = useMemo(() => {
    if (people) return people;
    const flat = items ?? groups?.flatMap((g) => g.items);
    if (!flat || flat.length <= OWNER_KPI_DRAWER_PAGE_SIZE) return undefined;
    return ownerKpiPeopleFromItems(flat, 'People to talk to');
  }, [people, items, groups]);

  const useWide =
    wide ??
    ((groups?.reduce((n, g) => n + g.items.length, 0) ?? 0) + (items?.length ?? 0) > 5);

  return (
    <OwnerKpiPanel
      open={open}
      onClose={onClose}
      title={ownerPanelFriendlyText(title)}
      scope={scope}
      value={displayValue}
      why={whyText}
      ramp={rampBullets}
      nextPlan={nextPlan}
      stats={panelStats}
      chart={chartData}
      people={peopleFocus}
      groups={groups}
      items={items}
      listTitle={listTitle}
      empty={empty}
      wide={useWide}
    />
  );
}
