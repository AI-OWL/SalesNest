'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  InsightBreakdownList,
  InsightQuickStats,
  InsightSidePanel,
  type InsightFact,
} from '@/components/analytics/InsightSidePanel';

export type OwnerKpiListItem = {
  id: string;
  title: string;
  detail?: string;
  trailing?: string;
  onSelect?: () => void;
};

export type OwnerKpiStat = {
  label: string;
  value: string;
  hint?: string;
};

export type OwnerKpiGroup = {
  title: string;
  count?: number;
  hint?: string;
  items: OwnerKpiListItem[];
};

export function useOwnerKpiDrawer<T extends string>() {
  const [kind, setKind] = useState<T | null>(null);
  const toggle = useCallback((next: T) => {
    setKind((cur) => (cur === next ? null : next));
  }, []);
  const clear = useCallback(() => setKind(null), []);
  return { kind, toggle, clear };
}

function statToFact(stat: OwnerKpiStat): InsightFact {
  const detail = stat.hint ? `${stat.value} · ${stat.hint}` : stat.value;
  return { label: stat.label, detail };
}

function itemToFact(item: OwnerKpiListItem, onClose: () => void): InsightFact {
  return {
    label: item.title,
    secondary: item.detail?.trim() || undefined,
    detail: item.trailing?.trim() || undefined,
    onSelect: item.onSelect
      ? () => {
          item.onSelect?.();
          onClose();
        }
      : undefined,
  };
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
  empty = 'Nothing in this bucket.',
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Hero number — matches the KPI card value when provided. */
  value?: string;
  why?: string;
  stats?: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  empty?: string;
  footer?: string;
  wide?: boolean;
}) {
  const sections = groups?.length
    ? groups
    : items
      ? [{ title: '', count: items.length, items }]
      : [];
  const totalRows = sections.reduce((n, g) => n + g.items.length, 0);

  const statFacts = useMemo(() => (stats ?? []).map(statToFact), [stats]);

  const itemFacts = useMemo(
    () => (items ?? []).map((item) => itemToFact(item, onClose)),
    [items, onClose],
  );

  const primaryFacts = useMemo(() => {
    if (groups?.length) return [];
    if (itemFacts.length > 0) return itemFacts;
    return statFacts;
  }, [groups, itemFacts, statFacts]);

  const displayValue = useMemo(() => {
    if (value != null && value !== '') return value;
    if (groups?.length) return undefined;
    if (itemFacts.length > 0 && !stats?.length) return String(itemFacts.length);
    if (statFacts.length > 0 && itemFacts.length === 0) return stats![0].value;
    return undefined;
  }, [value, groups, itemFacts.length, statFacts.length, stats]);

  const summary = why ?? subtitle ?? '';

  const learn = useMemo(() => {
    const steps: string[] = [];
    if (footer?.trim()) steps.push(footer.trim());
    if (totalRows === 0 && empty.trim()) steps.push(empty.trim());
    return steps;
  }, [footer, empty, totalRows]);

  const groupExtra = useMemo((): ReactNode => {
    if (!groups?.length) return null;
    return (
      <div className="space-y-6">
        {groups.map((group) => {
          const groupFacts = group.items.map((item) => itemToFact(item, onClose));
          if (groupFacts.length === 0) {
            return (
              <p key={group.title} className="text-sn-sm text-[color:var(--t2)]">
                {group.title}: none in this group.
              </p>
            );
          }
          const groupTitle = group.count != null ? `${group.title} (${group.count})` : group.title;
          return (
            <InsightBreakdownList
              key={group.title}
              title={groupTitle}
              facts={groupFacts}
              dense
            />
          );
        })}
      </div>
    );
  }, [groups, onClose]);

  const statsSummaryExtra = useMemo((): ReactNode => {
    if (!stats?.length || groups?.length || itemFacts.length === 0) return null;
    return (
      <section>
        <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          At a glance
        </h3>
        <InsightQuickStats
          className="mt-2.5"
          items={stats.map((s) => ({ label: s.label, value: s.value }))}
        />
      </section>
    );
  }, [stats, groups, itemFacts.length]);

  const groupStatsExtra = useMemo((): ReactNode => {
    if (!groups?.length || !stats?.length) return null;
    return (
      <section className="mb-2">
        <InsightQuickStats items={stats.map((s) => ({ label: s.label, value: s.value }))} />
      </section>
    );
  }, [groups, stats]);

  const panelExtra = useMemo((): ReactNode => {
    if (groupExtra) {
      return (
        <>
          {groupStatsExtra}
          {groupExtra}
        </>
      );
    }
    return statsSummaryExtra;
  }, [groupExtra, groupStatsExtra, statsSummaryExtra]);

  const useWide = wide ?? (Boolean(groups?.length) || primaryFacts.length > 6);

  return (
    <InsightSidePanel
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      value={displayValue}
      summary={summary}
      facts={primaryFacts}
      learnTitle="What to do"
      learn={learn}
      extra={panelExtra}
      wide={useWide}
    />
  );
}
