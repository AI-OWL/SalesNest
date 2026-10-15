'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  InsightBreakdownList,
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
  const detail = (item.trailing || item.detail || '').trim();
  return {
    label: item.title,
    detail,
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

  const primaryFacts = useMemo(() => {
    if (groups?.length) return statFacts;
    const flat = (items ?? []).map((item) => itemToFact(item, onClose));
    return [...statFacts, ...flat];
  }, [groups, items, onClose, statFacts]);

  const displayValue = value ?? stats?.[0]?.value ?? (totalRows > 0 ? String(totalRows) : undefined);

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
            />
          );
        })}
      </div>
    );
  }, [groups, onClose]);

  const useWide = wide ?? (Boolean(groups?.length) || primaryFacts.length > 6);

  return (
    <InsightSidePanel
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      value={displayValue}
      summary={summary}
      facts={groups?.length ? statFacts : primaryFacts}
      learnTitle="What to do"
      learn={learn}
      extra={groupExtra}
      wide={useWide}
    />
  );
}
