import type { TrainingDna } from './api';
import type { OwnerKpiGroup, OwnerKpiListItem } from '@/features/owner-portfolio/ownerKpiTypes';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import {
  FRESHNESS_META,
  formatPct,
  moduleNeedsReview,
  moduleReviewDetail,
  TRAINING_DNA_EMPTY,
} from './shared';

export type TrainingDnaKpiKind = 'dna' | 'needs_update' | 'modules' | 'objections';

const DRAWER_LIST_CAP = 5;

function capList<T>(rows: T[]): { shown: T[]; more: number } {
  if (rows.length <= DRAWER_LIST_CAP) return { shown: rows, more: 0 };
  return { shown: rows.slice(0, DRAWER_LIST_CAP), more: rows.length - DRAWER_LIST_CAP };
}

function moreInTabFooter(base: string, more: number): string {
  if (more <= 0) return base;
  return `${base} (${more} more in tab)`;
}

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
  let detail: string | undefined;
  if (item.is_gap) {
    detail = 'Add content for this section';
  } else if (item.behind_master_count > 0) {
    detail = `${item.behind_master_count} store${item.behind_master_count === 1 ? '' : 's'} off master copy`;
  } else if (item.freshness_reason?.detail) {
    detail = shortOwnerCopy(item.freshness_reason.detail, 52);
  }

  return {
    id: item.id,
    title: item.title,
    detail,
    trailing: status,
  };
}

function dnaPriorityRows(data: TrainingDna): OwnerKpiListItem[] {
  const rank: Record<string, number> = { stale: 0, aging: 1, gap: 2, current: 9 };
  return data.dna.items
    .filter((i) => i.freshness_status !== 'current')
    .slice()
    .sort(
      (a, b) =>
        (rank[a.freshness_status] ?? 8) - (rank[b.freshness_status] ?? 8) ||
        a.title.localeCompare(b.title),
    )
    .map(dnaItemToRow);
}

function moduleAdoptionDetail(m: TrainingDna['modules']['items'][number]): string {
  if (m.unadopted) return 'Not assigned to any store yet';
  const rate = formatPct(m.completion_rate);
  if (m.store_count > 0 && m.adoption_count < m.store_count) {
    return `${rate} completion · live at ${m.adoption_count} of ${m.store_count} stores`;
  }
  if (moduleNeedsReview(m)) {
    return shortOwnerCopy(moduleReviewDetail(m), 48);
  }
  return `${rate} completion across assigned stores`;
}

function moduleAdoptionDrawerRows(data: TrainingDna): OwnerKpiListItem[] {
  const modules = [...data.modules.items];
  if (modules.length === 0) return [];

  modules.sort((a, b) => {
    if (a.unadopted !== b.unadopted) return a.unadopted ? -1 : 1;
    const aReview = moduleNeedsReview(a);
    const bReview = moduleNeedsReview(b);
    if (aReview !== bReview) return aReview ? -1 : 1;
    return (a.completion_rate ?? 0) - (b.completion_rate ?? 0);
  });

  const needsAttention = modules.filter(moduleNeedsReview);
  const source =
    needsAttention.length > 0
      ? needsAttention
      : modules.filter((m) => !m.unadopted);

  return source.map((m) => ({
    id: m.id,
    title: m.title,
    detail: moduleAdoptionDetail(m),
    trailing: m.unadopted ? 'Unassigned' : formatPct(m.completion_rate),
  }));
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
  const objectionCats = [...data.objections.categories].sort(
    (a, b) => a.portfolio_avg_pass_rate - b.portfolio_avg_pass_rate,
  );

  switch (kind) {
    case 'dna': {
      const priority = capList(dnaPriorityRows(data));
      return {
        title: 'DNA current',
        value:
          totals.dnaTracked === 0 ? '0%' : `${Math.round(totals.dnaFreshPct)}%`,
        why: 'How much company information is current, not empty or outdated.',
        listTitle: 'Needs attention',
        footer: moreInTabFooter(
          'Open Company Information. Update stale or empty sections first.',
          priority.more,
        ),
        empty: 'All sections are current.',
        wide: false,
        stats: [
          { label: 'Stale', value: String(totals.stale) },
          { label: 'Empty', value: String(totals.gaps) },
          ...(totals.storesBehindMaster > 0
            ? [{ label: 'Off master', value: String(totals.storesBehindMaster) }]
            : []),
        ],
        items: priority.shown.length > 0 ? priority.shown : undefined,
      };
    }
    case 'needs_update': {
      const priority = capList(dnaPriorityRows(data));
      return {
        title: 'Content at risk',
        value: String(totals.needsUpdate),
        why: 'Sections that are empty, aging, or out of date. Training may use old talk tracks.',
        listTitle: 'Fix first',
        footer: moreInTabFooter(
          'Open Company Information. Clear stale items, then fill empty sections.',
          priority.more,
        ),
        empty: 'Nothing at risk right now.',
        wide: false,
        stats: [
          { label: 'Stale', value: String(totals.stale) },
          { label: 'Aging', value: String(totals.aging) },
          { label: 'Empty', value: String(totals.gaps) },
        ],
        items: priority.shown.length > 0 ? priority.shown : undefined,
      };
    }
    case 'modules': {
      const moduleRows = moduleAdoptionDrawerRows(data);
      const capped = capList(moduleRows);
      const reviewCount = totals.modulesFlagged;
      const unassigned = totals.modulesUnadopted;
      const flaggedAssigned = data.modules.items.filter(
        (m) => m.flagged_for_review && !m.unadopted,
      ).length;

      if (totals.modulesTotal === 0) {
        return {
          title: 'Adoption',
          value: TRAINING_DNA_EMPTY,
          why: 'How much assigned training your teams have finished.',
          listTitle: 'Modules',
          footer: 'Open the module library tab. Publish or assign training to your stores.',
          empty: 'No modules in this scope yet.',
          wide: false,
          stats: [],
          items: undefined,
        };
      }

      return {
        title: 'Adoption',
        value: formatPct(totals.avgCompletion),
        why: 'Average completion on training that is assigned to stores in this scope.',
        listTitle:
          reviewCount > 0 ? 'Assign or fix first' : 'Lowest completion',
        footer: moreInTabFooter(
          unassigned > 0
            ? 'Module library: assign unassigned modules, then follow up on low completion.'
            : reviewCount > 0
              ? 'Module library: fix flagged modules and stores with low completion.'
              : 'Module library: assign training or ask managers to drive completion.',
          capped.more,
        ),
        empty: 'No modules in library.',
        wide: false,
        stats: [
          { label: 'Modules', value: String(totals.modulesTotal) },
          ...(unassigned > 0 ? [{ label: 'Unassigned', value: String(unassigned) }] : []),
          ...(flaggedAssigned > 0
            ? [{ label: 'Need review', value: String(flaggedAssigned) }]
            : []),
          ...(totals.avgRoleplayPass > 0
            ? [{ label: 'Roleplay pass', value: formatPct(totals.avgRoleplayPass) }]
            : []),
        ],
        items: capped.shown,
      };
    }
    case 'objections': {
      const objectionRows = objectionCats.map((c) => ({
        id: c.id,
        title: c.name,
        detail:
          c.weak_store_count > 0
            ? `${c.weak_store_count} store${c.weak_store_count === 1 ? '' : 's'} below target`
            : 'On track',
        trailing: formatPct(c.portfolio_avg_pass_rate),
      }));
      const capped = capList(objectionRows);
      const weakestLabel = totals.weakestName
        ? shortOwnerCopy(totals.weakestName, 24)
        : TRAINING_DNA_EMPTY;
      return {
        title: 'Practice gap',
        value:
          totals.weakestPassPct != null
            ? formatPct(totals.weakestPassPct)
            : totals.objectionCategories > 0
              ? String(totals.objectionCategories)
              : TRAINING_DNA_EMPTY,
        why: 'Lowest objection quiz pass rate across your stores.',
        listTitle: 'Weakest categories',
        footer: moreInTabFooter(
          totals.objectionCategories > 0
            ? 'Open Objections. Refresh talk tracks or ask managers to coach weak stores.'
            : 'Add objection talk tracks in Company Information, then assign training.',
          capped.more,
        ),
        empty: 'No objection data yet.',
        wide: false,
        stats: [
          { label: 'Weakest', value: weakestLabel },
          { label: 'Weak stores', value: String(totals.weakStores) },
          ...(totals.portfolioObjectionPass != null
            ? [{ label: 'Portfolio avg', value: formatPct(totals.portfolioObjectionPass) }]
            : []),
        ],
        items: capped.shown.length > 0 ? capped.shown : undefined,
      };
    }
  }
}
