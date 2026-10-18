import type {
  OwnerKpiDrawerReport,
  OwnerKpiGroup,
  OwnerKpiListItem,
  OwnerKpiStat,
} from '@/features/owner-portfolio/ownerKpiTypes';
import { OWNER_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import {
  readinessTone,
  type BenchmarkingModel,
  type PeerBenchmarkMetric,
  type PlaybookRow,
  type StoreLeaderboardRow,
} from './model';

export type BenchmarkingKpiKind = 'lagging' | 'portfolio' | 'peers' | 'playbooks';

export type BenchmarkingScope = {
  branchId: string | null;
  branchName: string | null;
};

export type BenchmarkingKpiTotals = {
  scopeLabel: string;
  storeCount: number;
  belowFloor: number;
  gathering: number;
  amberStores: number;
  redStores: number;
  avgReadiness: number | null;
  bestReadiness: number | null;
  worstReadiness: number | null;
  readinessSpread: number | null;
  slowestRampDays: number | null;
  medianRampDays: number | null;
  peerMetricsLive: number;
  peerBehind: number;
  peerAhead: number;
  playbooksTotal: number;
  playbooksSuggested: number;
  playbooksMeasured: number;
  playbookTargetStores: number;
  activeStoreReadiness: number | null;
};

function aheadOfMedian(metric: PeerBenchmarkMetric): boolean | null {
  if (metric.you == null || metric.peerMedian == null) return null;
  const raw = metric.lowerIsBetter
    ? metric.peerMedian - metric.you
    : metric.you - metric.peerMedian;
  return raw >= 0;
}

export function peerMetricsForScope(
  model: BenchmarkingModel,
  scope: BenchmarkingScope,
): PeerBenchmarkMetric[] {
  const current =
    scope.branchId || scope.branchName
      ? model.leaderboard.find(
          (r) =>
            (scope.branchId && r.id === scope.branchId) ||
            (scope.branchName && r.store === scope.branchName),
        ) ?? null
      : null;

  if (!current) return model.peerMetrics;

  return model.peerMetrics.map((m) => {
    const you =
      m.id === 'ramp'
        ? current.rampDays
        : m.id === 'readiness'
          ? current.readinessAvg
          : current.turnoverRate;
    return { ...m, you };
  });
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function computeBenchmarkingKpiTotals(
  model: BenchmarkingModel,
  scope: BenchmarkingScope,
): BenchmarkingKpiTotals {
  const rows = model.leaderboard;
  const readinessVals = rows.map((r) => r.readinessAvg).filter((n): n is number => n != null);
  const rampVals = rows.map((r) => r.rampDays).filter((d): d is number => d != null);

  const belowFloor = rows.filter((r) => r.readinessAvg != null && r.readinessAvg < 40).length;
  const gathering = rows.filter((r) => r.readinessAvg == null).length;
  const amberStores = rows.filter((r) => readinessTone(r.readinessAvg) === 'amber').length;
  const redStores = rows.filter((r) => readinessTone(r.readinessAvg) === 'red').length;

  const avgReadiness =
    readinessVals.length > 0
      ? Math.round(readinessVals.reduce((s, n) => s + n, 0) / readinessVals.length)
      : null;
  const bestReadiness = readinessVals.length ? Math.max(...readinessVals) : null;
  const worstReadiness = readinessVals.length ? Math.min(...readinessVals) : null;
  const readinessSpread =
    bestReadiness != null && worstReadiness != null ? bestReadiness - worstReadiness : null;

  const peerRows = peerMetricsForScope(model, scope);
  let peerBehind = 0;
  let peerAhead = 0;
  let peerMetricsLive = 0;
  for (const m of peerRows) {
    if (!m.peerAvailable) continue;
    peerMetricsLive += 1;
    const ahead = aheadOfMedian(m);
    if (ahead === true) peerAhead += 1;
    if (ahead === false) peerBehind += 1;
  }

  const current =
    scope.branchId || scope.branchName
      ? rows.find(
          (r) =>
            (scope.branchId && r.id === scope.branchId) ||
            (scope.branchName && r.store === scope.branchName),
        ) ?? null
      : null;

  const suggested = model.playbooks.filter((p) => p.status === 'suggested');
  const measured = model.playbooks.filter((p) => p.status === 'measured');
  const targetStores = new Set(model.playbooks.flatMap((p) => p.targetStores));

  return {
    scopeLabel: scope.branchName ?? model.groupName,
    storeCount: model.storeCount,
    belowFloor,
    gathering,
    amberStores,
    redStores,
    avgReadiness,
    bestReadiness,
    worstReadiness,
    readinessSpread,
    slowestRampDays: rampVals.length ? Math.max(...rampVals) : null,
    medianRampDays: median(rampVals) != null ? Math.round(median(rampVals)!) : null,
    peerMetricsLive,
    peerBehind,
    peerAhead,
    playbooksTotal: model.playbooks.length,
    playbooksSuggested: suggested.length,
    playbooksMeasured: measured.length,
    playbookTargetStores: targetStores.size,
    activeStoreReadiness: current?.readinessAvg ?? null,
  };
}

function storeRowToItem(s: StoreLeaderboardRow): OwnerKpiListItem {
  return {
    id: s.id,
    title: s.store,
    detail: [s.brand, s.risk, s.activeHires ? `${s.activeHires} ramping` : null]
      .filter(Boolean)
      .join(' · '),
    chips: [
      s.readinessAvg != null ? `Ready ${s.readinessAvg}` : 'Gathering',
      `${s.moduleCompletionPct}% modules`,
      s.quizAvg != null ? `Quiz ${s.quizAvg}` : null,
    ].filter(Boolean) as string[],
    trailing: s.readinessAvg != null ? String(s.readinessAvg) : OWNER_EMPTY,
  };
}

function playbookToItem(p: PlaybookRow): OwnerKpiListItem {
  return {
    id: p.id,
    title: p.headline,
    detail: `${p.sourceStore} · ${p.detail}`,
    chips: [p.category, `${p.targetStores.length} targets`],
    trailing: p.resultingImprovement ?? p.status,
  };
}

export function buildBenchmarkingKpiDrawerReport(
  kind: BenchmarkingKpiKind,
  model: BenchmarkingModel,
  scope: BenchmarkingScope,
): OwnerKpiDrawerReport {
  const totals = computeBenchmarkingKpiTotals(model, scope);
  const peerRows = peerMetricsForScope(model, scope);

  switch (kind) {
    case 'lagging': {
      const floor = model.leaderboard.filter(
        (r) => r.readinessAvg != null && r.readinessAvg < 40,
      );
      const watch = model.leaderboard.filter((r) => readinessTone(r.readinessAvg) === 'amber');
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Below 40',
          count: floor.length,
          hint: 'Coach before compare',
          items: floor.map(storeRowToItem),
        },
        {
          title: 'Watch 40 to 69',
          count: watch.length,
          items: watch.map(storeRowToItem),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Stores needing lift',
        value: String(totals.belowFloor),
        subtitle: `${model.groupName} · LMS readiness floor`,
        why: 'Readiness under 40: not enough quiz and module signal for fair store to store compare.',
        ramp: [
          'Run a module and quiz sprint at every store under 40.',
          'Pair each weak rooftop with a mentor store from the top of the list.',
          'Ask managers to clear reviews so scores refresh within 7 days.',
        ],
        listTitle: 'Rooftops',
        footer: 'Open Store vs Store and start with the lowest score.',
        empty: 'No stores below the 40 floor.',
        wide: floor.length + watch.length > 6,
        stats: [
          { label: 'Below 40', value: String(totals.belowFloor) },
          { label: 'Gathering data', value: String(totals.gathering) },
          {
            label: 'Weakest',
            value: totals.worstReadiness != null ? String(totals.worstReadiness) : OWNER_EMPTY,
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items:
          groups.length === 0 && totals.gathering > 0
            ? model.leaderboard
                .filter((r) => r.readinessAvg == null)
                .map(storeRowToItem)
            : undefined,
      };
    }
    case 'portfolio': {
      const sorted = [...model.leaderboard].sort(
        (a, b) => (a.readinessAvg ?? 101) - (b.readinessAvg ?? 101),
      );
      return {
        title: 'Portfolio readiness',
        value: totals.avgReadiness != null ? String(totals.avgReadiness) : OWNER_EMPTY,
        subtitle: totals.scopeLabel,
        why: 'Blended module completion and quiz signal across rooftops.',
        ramp: [
          'Copy the training calendar from your highest readiness store.',
          'Coach the bottom three rooftops until spread shrinks.',
          'Review quiz pass rate with every manager each week.',
        ],
        listTitle: 'Ranked rooftops',
        footer: 'Borrow playbooks from the top row before pushing training wide.',
        empty: 'No readiness scores yet.',
        wide: sorted.length > 6,
        stats: [
          { label: 'Rooftops', value: String(totals.storeCount) },
          {
            label: 'Spread',
            value: totals.readinessSpread != null ? `${totals.readinessSpread} pts` : '0 pts',
            hint:
              totals.bestReadiness != null && totals.worstReadiness != null
                ? `${totals.worstReadiness} to ${totals.bestReadiness}`
                : undefined,
          },
          {
            label: 'Median ramp',
            value: totals.medianRampDays != null ? `${totals.medianRampDays}d` : '0d',
          },
        ],
        items: sorted.map(storeRowToItem),
      };
    }
    case 'peers': {
      const items = peerRows
        .filter((m) => m.you != null)
        .map((m) => {
          const ahead = aheadOfMedian(m);
          return {
            id: m.id,
            title: m.label,
            detail: m.gapSentence ?? m.directionHint,
            trailing:
              ahead === null
                ? 'Need more stores'
                : ahead
                  ? 'Ahead of median'
                  : 'Behind median',
          };
        });

      return {
        title: scope.branchName ? `${scope.branchName} vs portfolio` : 'Peer position',
        value: String(totals.peerBehind),
        subtitle: scope.branchName
          ? 'Metrics behind your portfolio median'
          : `${model.groupName} · group average`,
        why: 'Median and top quartile use your own rooftops only, never invented competitors.',
        ramp: [
          'Close gaps behind median before you add headcount.',
          'Assign one metric fix per store from the list below.',
          'Pair a behind store with a rooftop that leads the same gauge.',
        ],
        listTitle: 'Metrics',
        footer: scope.branchName
          ? 'Open Peer Benchmark for gauge detail.'
          : 'Select a branch in the header to see one rooftop vs the group.',
        empty: totals.peerMetricsLive === 0
          ? model.peerCohortNote
          : 'No metrics behind median right now.',
        wide: items.length > 4,
        stats: [
          { label: 'Behind median', value: String(totals.peerBehind) },
          { label: 'Ahead', value: String(totals.peerAhead) },
          { label: 'Gauges live', value: String(totals.peerMetricsLive) },
          {
            label: 'Your readiness',
            value:
              totals.activeStoreReadiness != null
                ? String(totals.activeStoreReadiness)
                : totals.avgReadiness != null
                  ? String(totals.avgReadiness)
                  : OWNER_EMPTY,
          },
        ],
        items,
      };
    }
    case 'playbooks': {
      const suggested = model.playbooks.filter((p) => p.status === 'suggested');
      const other = model.playbooks.filter((p) => p.status !== 'suggested');
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Suggested',
          count: suggested.length,
          hint: 'Ready to copy',
          items: suggested.map(playbookToItem),
        },
        {
          title: 'In flight',
          count: other.length,
          items: other.map(playbookToItem),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Best-practice playbooks',
        value: String(totals.playbooksSuggested),
        subtitle: `${model.groupName} · from top performers`,
        why: 'Surfaced when a store beats group readiness by a meaningful margin.',
        ramp: [
          'Push one suggested playbook to stores with the same skill gap.',
          'Check scores after 2 weeks and drop playbooks that do not move.',
          'Ask the winning manager to record a short walkthrough for peers.',
        ],
        listTitle: 'Playbooks',
        footer: 'Push a suggested playbook to stores with the same objection gap.',
        empty: 'No playbooks yet. They appear when a store is strong enough to copy.',
        wide: model.playbooks.length > 4,
        stats: [
          { label: 'Suggested', value: String(totals.playbooksSuggested) },
          { label: 'Measured', value: String(totals.playbooksMeasured) },
          { label: 'Target stores', value: String(totals.playbookTargetStores) },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items:
          groups.length === 0 && model.playbooks.length > 0
            ? model.playbooks.map(playbookToItem)
            : undefined,
      };
    }
  }
}
