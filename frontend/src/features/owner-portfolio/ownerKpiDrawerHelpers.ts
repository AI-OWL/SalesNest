import type { OwnerKpiChartBar, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import { ownerPanelFriendlyText } from '@/features/owner-portfolio/ownerPanelShort';

const PAGE_SIZE = 5;

export const OWNER_KPI_DRAWER_PAGE_SIZE = PAGE_SIZE;

/** Default when a KPI drawer has no rows to list. */
export const OWNER_KPI_DRAWER_EMPTY =
  'No data to show yet. Your list will fill in as stores and reps use training.';

export function ownerKpiStatsToChart(stats: OwnerKpiStat[] | undefined): OwnerKpiChartBar[] {
  if (!stats?.length) return [];
  return stats
    .map((s) => {
      const raw = s.value.replace(/,/g, '');
      const num = Number.parseFloat(raw.replace(/[^0-9.]/g, ''));
      if (!Number.isFinite(num)) return null;
      return {
        label: ownerPanelFriendlyText(s.label),
        value: num,
        display: ownerPanelFriendlyText(s.hint ? `${s.value} (${s.hint})` : s.value),
      };
    })
    .filter((x): x is OwnerKpiChartBar => x != null);
}

/** Short ramp bullets when a KPI builder does not set `ramp` explicitly. */
export function ownerKpiInferRamp(input: {
  footer: string;
  stats?: OwnerKpiStat[];
  items?: OwnerKpiListItem[];
}): string[] {
  const bullets: string[] = [];
  const lead = input.items?.[0]?.title?.trim();
  if (lead) {
    bullets.push(`Coach ${ownerPanelFriendlyText(lead)} first. Loop in that store manager this week.`);
  }
  const stat = input.stats?.find((s) => s.value && s.value !== '0');
  if (stat) {
    bullets.push(
      `Set a weekly target for ${ownerPanelFriendlyText(stat.label.toLowerCase())}. Review until ${ownerPanelFriendlyText(stat.value)} improves.`,
    );
  }
  if (bullets.length < 2) {
    bullets.push('Share this breakdown with each store manager on your next standup.');
  }
  return bullets.slice(0, 4).map((b) => ownerPanelFriendlyText(b));
}

export function ownerKpiNormalizeBullets(lines?: string | string[]): string[] {
  if (!lines) return [];
  const arr = Array.isArray(lines) ? lines : [lines];
  return arr
    .map((l) => ownerPanelFriendlyText(l.trim()))
    .filter(Boolean);
}

export function ownerKpiPeopleFromItems(
  items: OwnerKpiListItem[] | undefined,
  roleLabel = 'People to talk to',
): { role: string; names: string[] } | undefined {
  if (!items?.length) return undefined;
  const names = items
    .map((i) => ownerPanelFriendlyText(i.title))
    .filter(Boolean)
    .slice(0, 12);
  if (names.length === 0) return undefined;
  return { role: roleLabel, names };
}
