import type { TrainingDna } from './api';
import type { OwnerKpiGroup, OwnerKpiListItem } from '@/features/owner-portfolio/ownerKpiTypes';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import {
  FRESHNESS_META,
  formatPct,
  moduleNeedsReview,
  moduleReviewDetail,
} from './shared';

export type TrainingDnaKpiKind = 'dna' | 'needs_update' | 'modules' | 'objections';

export type TrainingDnaKpiTotals = {
  dnaFreshPct: number;
  dnaTracked: number;
  needsUpdate: number;
  stale: number;
  aging: number;
  gaps: number;
  storesBehindMaster: number;
  pendingDnaApprovals: number;
  flaggedStaleLinked: number;
  modulesFlagged: number;
  modulesUnadopted: number;
  modulesTotal: number;
  avgCompletion: number;
  avgRoleplayPass: number;
  objectionCategories: number;
  portfolioObjectionPass: number | null;
  weakestName: string | null;
  weakestPassPct: number | null;
  weakStores: number;
  marketSignals: number;
  practiceGapPts: number | null;
};

export function computeTrainingDnaKpiTotals(data: TrainingDna): TrainingDnaKpiTotals {
  const dna = data.dna.summary;
  const mods = data.modules.summary;
  const obj = data.objections.summary;
  const categories = data.objections.categories;
  const weakestCat = categories
    .slice()
    .sort((a, b) => a.portfolio_avg_pass_rate - b.portfolio_avg_pass_rate)[0];

  const portfolioObjectionPass =
    categories.length > 0
      ? categories.reduce((s, c) => s + c.portfolio_avg_pass_rate, 0) / categories.length
      : null;

  const weakestPassPct = obj.weakest_avg ?? weakestCat?.portfolio_avg_pass_rate ?? null;

  const storesBehindMaster = data.dna.items.reduce(
    (n, i) => n + (i.behind_master_count ?? 0),
    0,
  );
  const pendingDnaApprovals = data.dna.items.filter((i) => i.pending_approval).length;
  const modulesUnadopted = data.modules.items.filter((m) => m.unadopted).length;

  const practiceGapPts =
    portfolioObjectionPass != null && weakestPassPct != null
      ? Math.max(0, Math.round(portfolioObjectionPass - weakestPassPct))
      : null;

  return {
    dnaFreshPct: dna.tracked_count === 0 ? 0 : dna.freshness_pct,
    dnaTracked: dna.tracked_count,
    needsUpdate: dna.stale_count + dna.aging_count + dna.gap_count,
    stale: dna.stale_count,
    aging: dna.aging_count,
    gaps: dna.gap_count,
    storesBehindMaster,
    pendingDnaApprovals,
    flaggedStaleLinked: data.flagged_stale_count ?? 0,
    modulesFlagged: mods.flagged_count,
    modulesUnadopted,
    modulesTotal: mods.total_modules,
    avgCompletion: mods.avg_completion_rate,
    avgRoleplayPass: mods.avg_roleplay_pass_rate,
    objectionCategories: obj.category_count,
    portfolioObjectionPass,
    weakestName: obj.weakest_name ?? weakestCat?.name ?? null,
    weakestPassPct,
    weakStores: weakestCat?.weak_store_count ?? 0,
    marketSignals: obj.market_signal_count ?? 0,
    practiceGapPts,
  };
}

function dnaItemToRow(item: TrainingDna['dna']['items'][number]): OwnerKpiListItem {
  const status = FRESHNESS_META[item.freshness_status]?.label ?? String(item.freshness_status);
  const chips = [
    status,
    item.modules_referencing > 0 ? `${item.modules_referencing} modules` : null,
    item.behind_master_count > 0 ? `${item.behind_master_count} stores behind` : null,
  ].filter(Boolean) as string[];

  return {
    id: item.id,
    title: item.title,
    detail: item.freshness_reason?.detail
      ? shortOwnerCopy(item.freshness_reason.detail, 56)
      : undefined,
    chips: chips.slice(0, 4),
    trailing: status,
  };
}

function dnaByStatus(data: TrainingDna, status: string): OwnerKpiListItem[] {
  return data.dna.items
    .filter((i) => i.freshness_status === status)
    .map(dnaItemToRow);
}

export function buildTrainingDnaKpiDrawerReport(
  kind: TrainingDnaKpiKind,
  data: TrainingDna,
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
  const totals = computeTrainingDnaKpiTotals(data);
  const flaggedModules = data.modules.items
    .filter(moduleNeedsReview)
    .slice()
    .sort((a, b) => (a.completion_rate ?? 101) - (b.completion_rate ?? 101));
  const objectionCats = [...data.objections.categories].sort(
    (a, b) => a.portfolio_avg_pass_rate - b.portfolio_avg_pass_rate,
  );

  switch (kind) {
    case 'dna': {
      const dnaGroups = [
        { title: 'Stale', count: totals.stale, items: dnaByStatus(data, 'stale') },
        { title: 'Aging', count: totals.aging, items: dnaByStatus(data, 'aging') },
        { title: 'No content', count: totals.gaps, items: dnaByStatus(data, 'gap') },
      ].filter((g) => (g.count ?? 0) > 0);
      return {
        title: 'DNA current',
        value:
          totals.dnaTracked === 0 ? '0%' : `${Math.round(totals.dnaFreshPct)}%`,
        why: 'Share of company information that is up to date in Hatch.',
        listTitle: 'By status',
        footer: 'Refresh stale sections in Company Information Manager.',
        empty: 'All DNA sections are current.',
        wide: totals.needsUpdate > 4,
        stats: [
          { label: 'Current', value: `${Math.round(totals.dnaFreshPct)}%` },
          { label: 'Stores off master', value: String(totals.storesBehindMaster) },
          { label: 'Pending approval', value: String(totals.pendingDnaApprovals) },
        ],
        groups: dnaGroups.length > 0 ? dnaGroups : undefined,
      };
    }
    case 'needs_update': {
      const updateGroups = [
        { title: 'Stale', count: totals.stale, items: dnaByStatus(data, 'stale') },
        { title: 'Aging', count: totals.aging, items: dnaByStatus(data, 'aging') },
        { title: 'No content', count: totals.gaps, items: dnaByStatus(data, 'gap') },
      ].filter((g) => (g.count ?? 0) > 0);
      return {
        title: 'Needs update',
        value: String(totals.needsUpdate),
        why: 'Stale, aging, or empty DNA. Training may use old talk tracks.',
        listTitle: 'Sections',
        footer: 'Fix the oldest stale sections first.',
        empty: 'Nothing needs an update.',
        wide: totals.needsUpdate > 4,
        stats: [
          { label: 'Stale', value: String(totals.stale) },
          { label: 'Aging', value: String(totals.aging) },
          { label: 'Linked flags', value: String(totals.flaggedStaleLinked) },
        ],
        groups: updateGroups.length > 0 ? updateGroups : undefined,
      };
    }
    case 'modules':
      return {
        title: 'Module review',
        value: String(totals.modulesFlagged),
        why: 'Low completion, stale content, or not adopted at stores.',
        listTitle: 'Modules',
        footer: 'Open Hatch Module Library and refresh flagged items.',
        empty: 'No modules flagged.',
        wide: flaggedModules.length > 4,
        stats: [
          { label: 'Completion', value: formatPct(totals.avgCompletion) },
          { label: 'Roleplay pass', value: formatPct(totals.avgRoleplayPass) },
          { label: 'Unadopted', value: String(totals.modulesUnadopted) },
        ],
        items: flaggedModules.map((m) => ({
          id: m.id,
          title: m.title,
          detail: shortOwnerCopy(moduleReviewDetail(m), 56),
          chips: [
            m.unadopted ? 'Unadopted' : 'Flagged',
            formatPct(m.completion_rate),
            m.avg_quiz_score > 0 ? `Quiz ${Math.round(m.avg_quiz_score)}` : null,
          ].filter(Boolean) as string[],
          trailing: m.unadopted ? 'Unadopted' : formatPct(m.completion_rate),
        })),
      };
    case 'objections':
      return {
        title: 'Objection practice',
        value:
          totals.weakestPassPct != null
            ? formatPct(totals.weakestPassPct)
            : totals.objectionCategories > 0
              ? String(totals.objectionCategories)
              : '—',
        why: 'Quiz pass rate by objection. Fix weak stores first.',
        listTitle: 'Categories',
        footer: 'Update talk tracks for the lowest pass rate category.',
        empty: 'No objection categories yet.',
        wide: objectionCats.length > 4,
        stats: [
          {
            label: 'Portfolio avg',
            value:
              totals.portfolioObjectionPass != null
                ? formatPct(totals.portfolioObjectionPass)
                : '—',
          },
          {
            label: 'Gap vs avg',
            value:
              totals.practiceGapPts != null ? `${totals.practiceGapPts} pts` : '—',
          },
          { label: 'Weak stores', value: String(totals.weakStores) },
        ],
        items: objectionCats.map((c) => ({
          id: c.id,
          title: c.name,
          detail: `${c.weak_store_count} weak store${c.weak_store_count === 1 ? '' : 's'}`,
          chips: [
            formatPct(c.portfolio_avg_pass_rate),
            c.weak_store_count > 0 ? `${c.weak_store_count} stores` : 'On track',
          ],
          trailing: formatPct(c.portfolio_avg_pass_rate),
        })),
      };
  }
}
