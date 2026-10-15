'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  InsightBreakdownList,
  InsightQuickStats,
  InsightSidePanel,
  type InsightFact,
} from '@/components/analytics/InsightSidePanel';
import {
  ownerPanelFriendlyText,
  ownerPanelLede,
  shortOwnerCopy,
} from '@/features/owner-portfolio/ownerPanelShort';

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

function statDisplay(stat: OwnerKpiStat): string {
  const value = stat.value.trim();
  const hint = stat.hint?.trim();
  if (!hint) return ownerPanelFriendlyText(value);
  return ownerPanelFriendlyText(`${value}, ${hint}`);
}

function pruneRedundantStats(stats: OwnerKpiStat[], hero?: string): OwnerKpiStat[] {
  if (!hero?.trim() || stats.length <= 1) return stats;
  const h = hero.trim();
  return stats.filter((s) => {
    const v = s.value.trim();
    if (v === h) return false;
    if (`${v}/${stats.find((x) => x.label === 'Rooftops')?.value}` === h) return false;
    return true;
  });
}

/** Rich row: name + context line + metric on the right. */
function friendlyField(value?: string): string | undefined {
  const t = value?.trim();
  if (!t) return undefined;
  return ownerPanelFriendlyText(t);
}

function listItemToFact(item: OwnerKpiListItem, onClose: () => void): InsightFact {
  return {
    label: ownerPanelFriendlyText(item.title),
    secondary: friendlyField(item.detail),
    detail: friendlyField(item.trailing),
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
  listTitle = 'Who and what counts',
  empty = 'Nothing in this bucket right now.',
  footer,
  wide,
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
}) {
  const displayValue = useMemo(() => {
    if (value != null && value !== '') return value;
    if (groups?.length) return undefined;
    const itemCount = items?.length ?? 0;
    if (itemCount > 0 && !stats?.length) return String(itemCount);
    if (stats?.length && itemCount === 0) return stats[0].value;
    return undefined;
  }, [value, groups, items?.length, stats]);

  const snapshotStats = useMemo(() => {
    const rows = pruneRedundantStats(stats ?? [], displayValue);
    return rows.map((s) => ({
      label: ownerPanelFriendlyText(s.label),
      value: statDisplay(s),
    }));
  }, [stats, displayValue]);

  const itemFacts = useMemo(
    () => (items ?? []).map((item) => listItemToFact(item, onClose)),
    [items, onClose],
  );

  const totalRows = useMemo(() => {
    if (groups?.length) return groups.reduce((n, g) => n + g.items.length, 0);
    return itemFacts.length;
  }, [groups, itemFacts.length]);

  const summary = ownerPanelLede([subtitle, why]);

  const nextStep = footer?.trim() ? shortOwnerCopy(footer.replace(/^Next:\s*/i, ''), 96) : '';

  const snapshotExtra = useMemo((): ReactNode => {
    if (snapshotStats.length === 0) return null;
    return (
      <section>
        <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          Snapshot
        </h3>
        <InsightQuickStats className="mt-2.5" items={snapshotStats} />
      </section>
    );
  }, [snapshotStats]);

  const groupExtra = useMemo((): ReactNode => {
    if (!groups?.length) return null;
    return (
      <div className="space-y-6">
        {groups.map((group) => {
          const groupFacts = group.items.map((item) => listItemToFact(item, onClose));
          if (groupFacts.length === 0) {
            return (
              <p key={group.title} className="text-sn-sm text-[color:var(--t2)]">
                {group.title}: none listed.
              </p>
            );
          }
          const groupTitle = group.count != null ? `${group.title} (${group.count})` : group.title;
          const hint = group.hint?.trim();
          return (
            <div key={group.title}>
              {hint ? (
                <p className="mb-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                  {ownerPanelFriendlyText(hint)}
                </p>
              ) : null}
              <InsightBreakdownList title={groupTitle} facts={groupFacts} dense={groupFacts.length > 6} />
            </div>
          );
        })}
      </div>
    );
  }, [groups, onClose]);

  const itemsExtra = useMemo((): ReactNode => {
    if (itemFacts.length === 0) return null;
    const title = ownerPanelFriendlyText(
      itemFacts.some((f) => f.onSelect) ? 'Details' : listTitle,
    );
    return (
      <InsightBreakdownList
        title={title}
        facts={itemFacts}
        dense={itemFacts.length > 6}
      />
    );
  }, [itemFacts, listTitle]);

  const emptyExtra = useMemo((): ReactNode => {
    if (totalRows > 0 || itemFacts.length > 0) return null;
    if (groups?.length) return null;
    return (
      <p className="rounded-[10px] border border-dashed border-[color:var(--line2)] px-3.5 py-3 text-sn-sm leading-relaxed text-[color:var(--t2)]">
        {shortOwnerCopy(empty, 140)}
      </p>
    );
  }, [totalRows, itemFacts.length, groups, empty]);

  const panelExtra = useMemo((): ReactNode => {
    const blocks = [snapshotExtra, itemsExtra, emptyExtra, groupExtra].filter(Boolean);
    if (blocks.length === 0) return null;
    return <div className="space-y-6">{blocks}</div>;
  }, [snapshotExtra, itemsExtra, emptyExtra, groupExtra]);

  return (
    <InsightSidePanel
      open={open}
      onClose={onClose}
      title={ownerPanelFriendlyText(title)}
      value={displayValue}
      summary={summary}
      facts={[]}
      learnTitle="Next step"
      learn={nextStep ? [nextStep] : []}
      extra={panelExtra}
      wide={wide}
    />
  );
}
