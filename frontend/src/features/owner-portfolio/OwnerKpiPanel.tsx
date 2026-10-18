'use client';

import { useMemo } from 'react';
import {
  AnalyticsKpiDrawer,
  type AnalyticsKpiPart,
} from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { OWNER_KPI_DRAWER_EMPTY } from '@/features/owner-portfolio/ownerKpiDrawerHelpers';
import { ownerPanelFriendlyText, shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import type {
  OwnerKpiChartBar,
  OwnerKpiGroup,
  OwnerKpiListItem,
  OwnerKpiPeopleFocus,
  OwnerKpiStat,
} from '@/features/owner-portfolio/ownerKpiTypes';

function flattenItems(groups?: OwnerKpiGroup[], items?: OwnerKpiListItem[]): OwnerKpiListItem[] {
  const fromGroups = groups?.flatMap((g) => g.items) ?? [];
  const direct = items ?? [];
  return [...fromGroups, ...direct];
}

function drawerEmptyMessage(custom?: string): string {
  const raw = custom?.trim();
  if (!raw || raw === 'Nothing here yet.' || raw === 'Nothing in this bucket right now.') {
    return OWNER_KPI_DRAWER_EMPTY;
  }
  return shortOwnerCopy(ownerPanelFriendlyText(raw), 120);
}

function ownerRowsToParts(
  stats: OwnerKpiStat[] | undefined,
  rows: OwnerKpiListItem[],
  people: OwnerKpiPeopleFocus | undefined,
): AnalyticsKpiPart[] {
  const statParts: AnalyticsKpiPart[] = (stats ?? []).map((s) => ({
    label: ownerPanelFriendlyText(s.label),
    value: ownerPanelFriendlyText(s.hint ? `${s.value} (${s.hint})` : s.value),
  }));

  const rowParts: AnalyticsKpiPart[] = rows.map((item) => ({
    label: ownerPanelFriendlyText(item.title),
    value: item.trailing ? ownerPanelFriendlyText(item.trailing) : '',
    secondary: item.detail ? ownerPanelFriendlyText(item.detail) : undefined,
  }));

  const peopleParts: AnalyticsKpiPart[] = (people?.names ?? []).map((name) => ({
    label: name,
    value: '',
  }));

  return [...statParts, ...rowParts, ...peopleParts];
}

export function OwnerKpiPanel({
  open,
  onClose,
  title,
  scope,
  value,
  why,
  ramp,
  nextPlan,
  stats,
  chart,
  people,
  groups,
  items,
  listTitle,
  empty,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  scope?: string;
  value?: string;
  why?: string;
  ramp?: string[];
  nextPlan?: string;
  stats?: OwnerKpiStat[];
  chart?: OwnerKpiChartBar[];
  people?: OwnerKpiPeopleFocus;
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  listTitle?: string;
  empty?: string;
  wide?: boolean;
}) {
  const whyText = why?.trim() ? ownerPanelFriendlyText(why) : '';
  const rampBullets = ramp?.map((l) => ownerPanelFriendlyText(l)).filter(Boolean) ?? [];
  const planText = nextPlan?.trim() ? ownerPanelFriendlyText(nextPlan) : '';

  const learnSteps = useMemo(() => {
    const steps = [...rampBullets];
    if (planText) steps.push(planText);
    return steps.slice(0, 4);
  }, [rampBullets, planText]);

  const allRows = useMemo(() => flattenItems(groups, items), [groups, items]);

  const parts = useMemo(
    () => ownerRowsToParts(stats, allRows, people),
    [stats, allRows, people],
  );

  const displayParts =
    parts.length > 0
      ? parts
      : [{ label: 'Status', value: drawerEmptyMessage(empty) }];

  const summary =
    whyText ||
    (allRows.length === 0 && learnSteps.length === 0 ? drawerEmptyMessage(empty) : '');

  const series = useMemo(() => {
    const points = (chart ?? []).map((bar) => bar.value).filter((n) => Number.isFinite(n));
    return points.length >= 2 ? points : undefined;
  }, [chart]);

  const factsTitle = listTitle?.trim() ? ownerPanelFriendlyText(listTitle) : 'Breakdown';

  const fallbackRamp =
    learnSteps[0] ??
    (allRows.length > 0
      ? `Start with ${ownerPanelFriendlyText(allRows[0].title)}.`
      : 'Open the chart below for the next step.');

  return (
    <AnalyticsKpiDrawer
      open={open}
      onClose={onClose}
      title={ownerPanelFriendlyText(title)}
      subtitle={scope?.trim() ? ownerPanelFriendlyText(scope) : undefined}
      value={value?.trim() ?? ''}
      why={summary}
      parts={displayParts}
      ramp={learnSteps.length === 1 ? learnSteps[0] : learnSteps.length === 0 ? fallbackRamp : ''}
      learnSteps={learnSteps.length > 1 ? learnSteps : undefined}
      factsTitle={factsTitle}
      series={series}
      wide={wide}
    />
  );
}
