import type { OwnerManager } from '@/features/owner-portfolio/api';
import type { OwnerKpiGroup, OwnerKpiListItem } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  bandLabel,
  bandSectionTitle,
  BAND_SECTION_ORDER,
  type BranchCatalogCard,
  type OnboardingStage,
} from './priority';

export type BranchCatalogKpiKind =
  | 'stores'
  | 'attention'
  | 'ready'
  | 'no_admin'
  | 'training';

export type BranchCatalogKpiTotals = {
  storeCount: number;
  attentionCount: number;
  healthyCount: number;
  newCount: number;
  readyCount: number;
  noAdminCount: number;
  avgModulePct: number | null;
  avgDnaPct: number | null;
  stalledHires: number;
  invitePendingCount: number;
};

export function computeBranchCatalogKpiTotals(
  cards: BranchCatalogCard[],
  managersByOrg: Map<string, OwnerManager[]>,
): BranchCatalogKpiTotals {
  let moduleSum = 0;
  let moduleN = 0;
  let dnaSum = 0;
  let dnaN = 0;
  let stalledHires = 0;
  let noAdminCount = 0;
  let invitePendingCount = 0;
  let attentionCount = 0;
  let healthyCount = 0;
  let newCount = 0;
  const readyCount = cards.filter((c) => c.onboarding === 'ready').length;

  for (const c of cards) {
    if (c.band === 'critical' || c.band === 'watch') attentionCount += 1;
    if (c.band === 'healthy') healthyCount += 1;
    if (c.band === 'new') newCount += 1;
    const hasAdmin = hasLiveBranchAdmin(c.dealership.id, managersByOrg);
    if (!hasAdmin) {
      noAdminCount += 1;
      if (c.invitePendingEmail) invitePendingCount += 1;
    }
    if (c.metrics) {
      moduleSum += c.metrics.module_completion_pct ?? 0;
      moduleN += 1;
      stalledHires += c.metrics.high_risk_dropoffs ?? 0;
      if (c.metrics.dna_completion_pct != null) {
        dnaSum += c.metrics.dna_completion_pct;
        dnaN += 1;
      }
    }
  }

  return {
    storeCount: cards.length,
    attentionCount,
    healthyCount,
    newCount,
    readyCount,
    noAdminCount,
    avgModulePct: moduleN > 0 ? Math.round(moduleSum / moduleN) : null,
    avgDnaPct: dnaN > 0 ? Math.round(dnaSum / dnaN) : null,
    stalledHires,
    invitePendingCount,
  };
}

export function hasLiveBranchAdmin(
  organizationId: string,
  managersByOrg: Map<string, OwnerManager[]>,
): boolean {
  const m = (managersByOrg.get(organizationId) ?? [])[0];
  return Boolean(m?.full_name?.trim() || m?.email?.trim());
}

function locationLine(c: BranchCatalogCard): string | null {
  const city = c.dealership.location_city?.trim();
  const region = c.dealership.location_region?.trim();
  if (city && region) return `${city}, ${region}`;
  return city || region || null;
}

function subline(c: BranchCatalogCard): string {
  return [c.dealership.brand?.trim(), locationLine(c)].filter(Boolean).join(' · ');
}

function metricChips(c: BranchCatalogCard, managersByOrg: Map<string, OwnerManager[]>): string[] {
  const m = c.metrics;
  const chips: string[] = [];
  if (!m) {
    chips.push('No telemetry');
  } else {
    if (m.dna_completion_pct != null) chips.push(`${Math.round(m.dna_completion_pct)}% DNA`);
    chips.push(`${Math.round(m.module_completion_pct ?? 0)}% mod`);
    if (m.avg_quiz_score != null) chips.push(`Quiz ${Math.round(m.avg_quiz_score)}`);
    if (m.active_new_hires > 0) chips.push(`${m.active_new_hires} hires`);
    if (m.high_risk_dropoffs > 0) chips.push(`${m.high_risk_dropoffs} stalled`);
  }
  if (hasLiveBranchAdmin(c.dealership.id, managersByOrg)) {
    const name = c.managerName?.trim()?.split(' ')[0];
    chips.push(name ? `Admin ${name}` : 'Admin ok');
  } else if (c.invitePendingEmail) {
    chips.push('Invite out');
  } else {
    chips.push('No admin');
  }
  const issue = c.highlights[0]?.label ?? c.reasons[0];
  if (issue && chips.length < 5) chips.push(issue);
  return chips.slice(0, 4);
}

function trailingForKind(
  kind: BranchCatalogKpiKind,
  c: BranchCatalogCard,
): string {
  switch (kind) {
    case 'stores':
      return bandLabel(c.band);
    case 'attention':
      return `P${c.priorityScore}`;
    case 'ready':
      return c.metrics != null ? `${Math.round(c.metrics.module_completion_pct)}%` : 'Ready';
    case 'no_admin':
      return c.invitePendingEmail ? 'Pending' : 'Missing';
    case 'training':
      return c.metrics != null ? `${Math.round(c.metrics.module_completion_pct)}%` : 'N/A';
  }
}

/** Compact row for the owner KPI panel. */
export function branchCardToKpiReportItem(
  kind: BranchCatalogKpiKind,
  c: BranchCatalogCard,
  managersByOrg: Map<string, OwnerManager[]>,
): OwnerKpiListItem {
  return {
    id: c.dealership.id,
    title: c.dealership.name,
    detail: subline(c) || undefined,
    chips: metricChips(c, managersByOrg),
    trailing: trailingForKind(kind, c),
  };
}

function mapItems(
  kind: BranchCatalogKpiKind,
  cards: BranchCatalogCard[],
  managersByOrg: Map<string, OwnerManager[]>,
): OwnerKpiListItem[] {
  return cards.map((c) => branchCardToKpiReportItem(kind, c, managersByOrg));
}

function group(
  title: string,
  hint: string,
  cards: BranchCatalogCard[],
  kind: BranchCatalogKpiKind,
  managersByOrg: Map<string, OwnerManager[]>,
): OwnerKpiGroup {
  return {
    title,
    count: cards.length,
    hint,
    items: mapItems(kind, cards, managersByOrg),
  };
}

export function buildBranchKpiDrawerReport(
  kind: BranchCatalogKpiKind,
  allCards: BranchCatalogCard[],
  managersByOrg: Map<string, OwnerManager[]>,
  totals: BranchCatalogKpiTotals,
  onboardingCounts: Record<OnboardingStage, number>,
): {
  title: string;
  value: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: { label: string; value: string; hint?: string }[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const critical = allCards.filter((c) => c.band === 'critical');
  const watch = allCards.filter((c) => c.band === 'watch');
  const readyRows = allCards.filter((c) => c.onboarding === 'ready');
  const noAdminRows = allCards.filter((c) => !hasLiveBranchAdmin(c.dealership.id, managersByOrg));
  const invitePending = noAdminRows.filter((c) => c.invitePendingEmail);
  const noInvite = noAdminRows.filter((c) => !c.invitePendingEmail);
  const withMetrics = allCards.filter((c) => c.metrics != null);
  const under40 = withMetrics.filter((c) => (c.metrics?.module_completion_pct ?? 0) < 40);
  const mid = withMetrics.filter(
    (c) => (c.metrics?.module_completion_pct ?? 0) >= 40 && (c.metrics?.module_completion_pct ?? 0) < 70,
  );
  const strong = withMetrics.filter((c) => (c.metrics?.module_completion_pct ?? 0) >= 70);

  switch (kind) {
    case 'stores':
      return {
        title: 'Your stores',
        value: String(totals.storeCount),
        why: 'Every rooftop by health band.',
        listTitle: 'All stores',
        footer: 'Fix critical and warning before setup stores slip.',
        empty: 'No stores yet.',
        wide: totals.storeCount > 4,
        stats: BAND_SECTION_ORDER.map((band) => ({
          label: bandSectionTitle(band),
          value: String(allCards.filter((c) => c.band === band).length),
        })),
        groups: BAND_SECTION_ORDER.map((band) =>
          group(
            bandSectionTitle(band),
            '',
            allCards.filter((c) => c.band === band),
            'stores',
            managersByOrg,
          ),
        ).filter((g) => (g.count ?? 0) > 0),
      };
    case 'attention':
      return {
        title: 'Needs attention',
        value: String(totals.attentionCount),
        why: 'Ranked by risk. Chips show training and admin.',
        listTitle: 'Stores',
        footer: 'Critical first, then warning.',
        empty: 'All clear.',
        wide: totals.attentionCount > 3,
        stats: [
          { label: 'Critical', value: String(critical.length) },
          { label: 'Warning', value: String(watch.length) },
          { label: 'Stalled hires', value: String(totals.stalledHires) },
        ],
        groups: [
          group(
            'Critical',
            'Act this week. Stalled hires, low DNA or modules, or manager backlog.',
            critical.sort((a, b) => b.priorityScore - a.priorityScore),
            'attention',
            managersByOrg,
          ),
          group(
            'Warning',
            'Watch ramp and coaching so these do not turn critical.',
            watch.sort((a, b) => b.priorityScore - a.priorityScore),
            'attention',
            managersByOrg,
          ),
        ].filter((g) => (g.count ?? 0) > 0),
      };
    case 'ready':
      return {
        title: 'Floor ready',
        value: String(totals.readyCount),
        why: 'Onboarding done. Safe to run floor traffic.',
        listTitle: 'Stores',
        footer: 'Copy playbooks from your strongest ready store.',
        empty: 'None ready yet.',
        wide: readyRows.length > 5,
        stats: [
          { label: 'Ready', value: String(onboardingCounts.ready) },
          { label: 'In progress', value: String(onboardingCounts.in_progress) },
          { label: 'Behind', value: String(onboardingCounts.behind) },
        ],
        items: mapItems(
          'ready',
          readyRows.sort((a, b) => a.dealership.name.localeCompare(b.dealership.name)),
          managersByOrg,
        ),
      };
    case 'no_admin':
      return {
        title: 'Admin gaps',
        value: String(totals.noAdminCount),
        why: 'Coaching needs an accepted store admin.',
        listTitle: 'Stores',
        footer: 'Invite or resend for each store below.',
        empty: 'All stores covered.',
        wide: noAdminRows.length > 4,
        stats: [
          { label: 'No admin', value: String(totals.noAdminCount) },
          { label: 'Invite pending', value: String(totals.invitePendingCount) },
          {
            label: 'Covered',
            value: String(totals.storeCount - totals.noAdminCount),
            hint: `of ${totals.storeCount}`,
          },
        ],
        groups: [
          group(
            'Invite pending',
            'Waiting on accept. Follow up if training is blocked.',
            invitePending,
            'no_admin',
            managersByOrg,
          ),
          group(
            'No admin assigned',
            'Send an invite from Team and Managers or Add a store flow.',
            noInvite,
            'no_admin',
            managersByOrg,
          ),
        ].filter((g) => (g.count ?? 0) > 0),
      };
    case 'training':
      return {
        title: 'Module progress',
        value: totals.avgModulePct != null ? `${totals.avgModulePct}%` : '0%',
        why: 'Group average. Weakest stores listed first.',
        listTitle: 'Stores',
        footer: 'Lift stores under 40% before the next hire wave.',
        empty: 'No training data yet.',
        wide: withMetrics.length > 4,
        stats: [
          {
            label: 'Avg modules',
            value: totals.avgModulePct != null ? `${totals.avgModulePct}%` : 'No data',
          },
          {
            label: 'Avg DNA',
            value: totals.avgDnaPct != null ? `${totals.avgDnaPct}%` : 'No data',
          },
          { label: 'Under 40%', value: String(under40.length) },
        ],
        groups: [
          group(
            'Under 40%',
            '',
            under40.sort(
              (a, b) =>
                (a.metrics?.module_completion_pct ?? 0) - (b.metrics?.module_completion_pct ?? 0),
            ),
            'training',
            managersByOrg,
          ),
          group(
            '40 to 69%',
            '',
            mid.sort(
              (a, b) =>
                (a.metrics?.module_completion_pct ?? 0) - (b.metrics?.module_completion_pct ?? 0),
            ),
            'training',
            managersByOrg,
          ),
          group(
            '70% plus',
            '',
            strong.sort(
              (a, b) =>
                (b.metrics?.module_completion_pct ?? 0) - (a.metrics?.module_completion_pct ?? 0),
            ),
            'training',
            managersByOrg,
          ),
        ].filter((g) => (g.count ?? 0) > 0),
      };
  }
}
