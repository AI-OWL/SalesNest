/**
 * Benchmarking model: portfolio leaderboard, peer gauges, playbook surfacing.
 *
 * Honesty rules (same as People & Readiness):
 * - Leaderboard columns use live dashboard fields only; unavailable metrics stay null.
 * - Gauges use within-portfolio median / top-quartile when ≥ PORTFOLIO_GAUGE_MIN stores
 *   have that metric. Platform anonymized peers stay off until a peer API ships
 *   (cohort ≥ PEER_MIN_COHORT). Never invent competitor figures.
 * - Playbook library never invents adoption or resulting improvement.
 */

import type {
  FingerprintData,
  OwnerDashboard,
  StoreRow,
} from '@/features/owner-portfolio/api';

/** Minimum anonymized *platform* peer cohort. Confirm with aggregation owners. */
export const PEER_MIN_COHORT = 8;

/** Minimum own-rooftops with a metric before portfolio median / quartile gauges render. */
export const PORTFOLIO_GAUGE_MIN = 2;

/** Readiness badge bands: matches BranchInsightPanel / portfolio 70·40 convention. */
export function readinessTone(value: number | null | undefined): 'green' | 'amber' | 'red' | 'neutral' {
  if (value == null) return 'neutral';
  if (value >= 70) return 'green';
  if (value >= 40) return 'amber';
  return 'red';
}

export type StoreLeaderboardRow = {
  id: string;
  store: string;
  brand: string;
  /** LMS-derived readiness 0–100 (completion + quiz when present). */
  readinessAvg: number | null;
  rampDays: number | null;
  /** Not available until HR turnover feed exists. */
  turnoverRate: number | null;
  /** Not available until revenue feed exists. */
  revenuePerRep: number | null;
  closeRate: number | null;
  moduleCompletionPct: number;
  quizAvg: number | null;
  dnaCompletionPct: number | null;
  risk: string;
  activeHires: number;
};

export type PeerMetricId = 'ramp' | 'readiness' | 'turnover' | 'revenuePerRep';

export type PeerBenchmarkMetric = {
  id: PeerMetricId;
  label: string;
  /** Shown muted next to the name. */
  directionHint: string;
  unit: 'days' | 'score' | 'pct' | 'money';
  lowerIsBetter: boolean;
  you: number | null;
  peerMedian: number | null;
  topQuartile: number | null;
  scaleMin: number;
  scaleMax: number;
  /** True when median / top-quartile ticks can be drawn. */
  peerAvailable: boolean;
  /** Where median/quartile came from: never fabricated competitors. */
  peerSource: 'portfolio' | 'platform' | 'none';
  /** Plain-language gap sentence; null when peers unavailable. */
  gapSentence: string | null;
};

export type PlaybookStatus = 'suggested' | 'queued' | 'adopted' | 'measured';

export type PlaybookRow = {
  id: string;
  /** Bold card headline. */
  headline: string;
  /** One-line mechanism detail. */
  detail: string;
  category: string;
  dnaModule: string;
  sourceStore: string;
  strengthMetric: string;
  strengthLiftPct: number;
  trainingSetup: string;
  targetStores: string[];
  status: PlaybookStatus;
  /** Stores that received the push. */
  pushedToCount: number | null;
  /** Stores that adopted: null until measured. */
  adoptedCount: number | null;
  pushedAt: string | null;
  /**
   * Measured before/after delta string, or null → UI shows "Too early to tell".
   * Never invent this client-side.
   */
  resultingImprovement: string | null;
};

export type BenchmarkingModel = {
  groupName: string;
  storeCount: number;
  peerSizeBand: string;
  peerCohortNote: string;
  leaderboard: StoreLeaderboardRow[];
  peerMetrics: PeerBenchmarkMetric[];
  playbooks: PlaybookRow[];
};

function formatMoneyShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${Math.round(abs / 1_000)}K`;
  return `$${Math.round(abs)}`;
}

export { formatMoneyShort };

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/** Linear-interpolated percentile; `p` in 0–1. */
function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0]!;
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo]!;
  const t = idx - lo;
  return sortedAsc[lo]! * (1 - t) + sortedAsc[hi]! * t;
}

function medianOf(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  return percentile(s, 0.5);
}

/**
 * Top-performing quartile edge:
 * - higher-is-better → 75th percentile
 * - lower-is-better → 25th percentile
 */
function topQuartileOf(nums: number[], lowerIsBetter: boolean): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  return percentile(s, lowerIsBetter ? 0.25 : 0.75);
}

function peerBand(storeCount: number): string {
  if (storeCount <= 3) return '1–3 rooftop groups';
  if (storeCount <= 8) return '4–8 rooftop groups';
  if (storeCount <= 15) return '9–15 rooftop groups';
  return '16+ rooftop groups';
}

/**
 * Store readiness from live LMS fields + optional fingerprint quiz signals.
 * No seeded noise.
 */
function readinessForStore(
  store: StoreRow,
  signals: FingerprintData['rep_readiness'] | undefined,
): number | null {
  const storeSignals = (signals ?? []).filter((s) => s.store === store.dealership_name);
  const quizFromSignals = storeSignals
    .map((s) => s.quiz_score)
    .filter((q): q is number => q != null);
  const quiz =
    quizFromSignals.length > 0
      ? avg(quizFromSignals)
      : store.avg_quiz_score;

  if (quiz == null && store.module_completion_pct <= 0) return null;
  if (quiz == null) return Math.round(store.module_completion_pct);
  return Math.round(store.module_completion_pct * 0.55 + quiz * 0.45);
}

function formatPeerValue(unit: PeerBenchmarkMetric['unit'], value: number): string {
  if (unit === 'days') return `${Math.round(value)}d`;
  if (unit === 'money') return formatMoneyShort(value);
  if (unit === 'pct') return `${Math.round(value * 10) / 10}%`;
  return String(Math.round(value));
}

function buildGapSentence(
  label: string,
  you: number,
  median: number,
  lowerIsBetter: boolean,
  unit: PeerBenchmarkMetric['unit'],
  peerSource: 'portfolio' | 'platform',
): string {
  const raw = lowerIsBetter ? median - you : you - median;
  const ahead = raw >= 0;
  const mag = formatPeerValue(unit, Math.abs(raw));
  const vs =
    peerSource === 'portfolio' ? 'your portfolio median' : 'the peer median';
  if (ahead) {
    return `You are ${mag} ahead of ${vs} on ${label.toLowerCase()}.`;
  }
  return `You are ${mag} behind ${vs} on ${label.toLowerCase()}.`;
}

function roundMetric(unit: PeerBenchmarkMetric['unit'], value: number): number {
  if (unit === 'pct') return Math.round(value * 10) / 10;
  if (unit === 'money') return Math.round(value);
  return Math.round(value);
}

/**
 * Build benchmarking views from the owner dashboard.
 * Gauge ticks = within-portfolio median / top quartile when enough stores have data.
 * Platform anonymized peers are not invented.
 */
export function buildBenchmarkingModel(
  data: OwnerDashboard,
  fingerprints?: FingerprintData | null,
): BenchmarkingModel {
  const signals = fingerprints?.rep_readiness ?? data.fingerprints?.rep_readiness ?? [];
  const corrByStore = new Map(data.correlations.map((c) => [c.store, c]));

  const leaderboard: StoreLeaderboardRow[] = data.stores.map((store) => {
    const corr = corrByStore.get(store.dealership_name);
    return {
      id: store.dealership_id,
      store: store.dealership_name,
      brand: store.brand,
      readinessAvg: readinessForStore(store, signals),
      rampDays: store.avg_onboarding_days,
      turnoverRate: null,
      revenuePerRep: null,
      closeRate: corr?.lead_to_sale_pct ?? store.lead_to_sale_pct,
      moduleCompletionPct: store.module_completion_pct,
      quizAvg: store.avg_quiz_score,
      dnaCompletionPct: store.dna_completion_pct ?? null,
      risk: store.risk,
      activeHires: store.active_new_hires,
    };
  });

  // Worst-first default: lowest readiness, then slowest ramp, then name.
  leaderboard.sort((a, b) => {
    const ra = a.readinessAvg ?? 999;
    const rb = b.readinessAvg ?? 999;
    if (ra !== rb) return ra - rb;
    const da = a.rampDays ?? -1;
    const db = b.rampDays ?? -1;
    if (da !== db) return db - da;
    return a.store.localeCompare(b.store);
  });

  const rampVals = leaderboard
    .map((r) => r.rampDays)
    .filter((d): d is number => d != null);
  const readyVals = leaderboard
    .map((r) => r.readinessAvg)
    .filter((d): d is number => d != null);
  const turnoverVals = leaderboard
    .map((r) => r.turnoverRate)
    .filter((d): d is number => d != null);
  const rprVals = leaderboard
    .map((r) => r.revenuePerRep)
    .filter((d): d is number => d != null);

  const groupRamp = avg(rampVals);
  const groupReadiness = avg(readyVals);
  const groupTurnover = avg(turnoverVals);
  const groupRpr = avg(rprVals);

  // Platform peer API not wired: never invent cross-dealer figures.
  const platformPeersReady = false;

  function buildMetric(args: {
    id: PeerMetricId;
    label: string;
    directionHint: string;
    unit: PeerBenchmarkMetric['unit'];
    lowerIsBetter: boolean;
    you: number | null;
    sample: number[];
    scaleMin: number;
    scaleMax: number;
  }): PeerBenchmarkMetric {
    const { sample, lowerIsBetter, unit, you } = args;
    let peerSource: PeerBenchmarkMetric['peerSource'] = 'none';
    let peerMedian: number | null = null;
    let topQuartile: number | null = null;

    if (platformPeersReady) {
      peerSource = 'platform';
      // Wired later from anonymized platform aggregation.
    } else if (sample.length >= PORTFOLIO_GAUGE_MIN) {
      peerSource = 'portfolio';
      const med = medianOf(sample);
      const top = topQuartileOf(sample, lowerIsBetter);
      peerMedian = med != null ? roundMetric(unit, med) : null;
      topQuartile = top != null ? roundMetric(unit, top) : null;
    }

    const peerAvailable =
      peerSource !== 'none' && peerMedian != null && topQuartile != null && you != null;

    let gapSentence: string | null = null;
    if (peerAvailable && you != null && peerMedian != null && peerSource !== 'none') {
      gapSentence = buildGapSentence(
        args.label,
        you,
        peerMedian,
        lowerIsBetter,
        unit,
        peerSource,
      );
    }

    const peak = Math.max(
      you ?? 0,
      peerMedian ?? 0,
      topQuartile ?? 0,
      ...sample,
      args.scaleMax * 0.25,
    );

    return {
      id: args.id,
      label: args.label,
      directionHint: args.directionHint,
      unit,
      lowerIsBetter,
      you,
      peerMedian,
      topQuartile,
      scaleMin: args.scaleMin,
      scaleMax: Math.max(args.scaleMax, Math.ceil(peak * 1.15)),
      peerAvailable,
      peerSource,
      gapSentence,
    };
  }

  const peerMetrics: PeerBenchmarkMetric[] = [
    buildMetric({
      id: 'ramp',
      label: 'Ramp time',
      directionHint: 'lower is better',
      unit: 'days',
      lowerIsBetter: true,
      you: groupRamp != null ? Math.round(groupRamp) : null,
      sample: rampVals,
      scaleMin: 0,
      scaleMax: 60,
    }),
    buildMetric({
      id: 'readiness',
      label: 'Readiness score average',
      directionHint: 'higher is better',
      unit: 'score',
      lowerIsBetter: false,
      you: groupReadiness != null ? Math.round(groupReadiness) : null,
      sample: readyVals,
      scaleMin: 0,
      scaleMax: 100,
    }),
    buildMetric({
      id: 'turnover',
      label: 'Turnover rate',
      directionHint: 'lower is better',
      unit: 'pct',
      lowerIsBetter: true,
      you: groupTurnover != null ? roundMetric('pct', groupTurnover) : null,
      sample: turnoverVals,
      scaleMin: 0,
      scaleMax: 40,
    }),
    buildMetric({
      id: 'revenuePerRep',
      label: 'Revenue per rep',
      directionHint: 'higher is better',
      unit: 'money',
      lowerIsBetter: false,
      you: groupRpr != null ? Math.round(groupRpr) : null,
      sample: rprVals,
      scaleMin: 0,
      scaleMax: 120_000,
    }),
  ];

  // Auto-surface: stores clearly above group readiness / completion.
  const readyBaseline = groupReadiness ?? 0;
  const winners = [...leaderboard]
    .filter((r) => r.readinessAvg != null && readyBaseline > 0)
    .map((r) => ({
      row: r,
      lift: Math.round((((r.readinessAvg ?? 0) - readyBaseline) / readyBaseline) * 100),
    }))
    .filter((w) => w.lift >= 8)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, 4);

  const laggards = [...leaderboard]
    .filter((r) => !winners.some((w) => w.row.id === r.id))
    .sort((a, b) => (a.readinessAvg ?? 0) - (b.readinessAvg ?? 0))
    .slice(0, 4);

  const DNA_TAGS = [
    { category: 'Objections', module: 'Financing objections' },
    { category: 'Trade-in', module: 'Trade-in anchoring' },
    { category: 'Product', module: 'Competitor bake-offs' },
    { category: 'Close', module: 'Warranty closeouts' },
  ] as const;

  const playbooks: PlaybookRow[] = winners.map((w, i) => {
    const tag = DNA_TAGS[i % DNA_TAGS.length]!;
    const targets = laggards.slice(0, 3).map((t) => t.store);
    return {
      id: `suggested-${w.row.id}`,
      headline: `${w.row.store}'s readiness is ${w.lift}% above group average`,
      detail: `Their ${w.row.brand} path runs at ${w.row.moduleCompletionPct}% module completion${
        w.row.quizAvg != null ? ` with quiz avg ${w.row.quizAvg}%` : ''
      }: consider cloning the ${tag.module.toLowerCase()} DNA/training setup into underperforming rooftops.`,
      category: tag.category,
      dnaModule: tag.module,
      sourceStore: w.row.store,
      strengthMetric: 'Readiness avg',
      strengthLiftPct: w.lift,
      trainingSetup: `${w.row.brand} path · ${w.row.moduleCompletionPct}% modules${
        w.row.quizAvg != null ? ` · quiz ${w.row.quizAvg}%` : ''
      }`,
      targetStores: targets.length
        ? targets
        : leaderboard.filter((r) => r.id !== w.row.id).slice(0, 2).map((r) => r.store),
      status: 'suggested',
      pushedToCount: null,
      adoptedCount: null,
      pushedAt: null,
      resultingImprovement: null,
    };
  });

  const portfolioGaugeReady = peerMetrics.some((m) => m.peerSource === 'portfolio');

  return {
    groupName: data.group_name,
    storeCount: data.stores.length,
    peerSizeBand: peerBand(data.stores.length),
    peerCohortNote: portfolioGaugeReady
      ? `Gauges use your own rooftops’ median and top quartile (≥${PORTFOLIO_GAUGE_MIN} stores with data). Platform anonymized peers (need ≥${PEER_MIN_COHORT} same-brand groups) are not wired yet.`
      : `Need at least ${PORTFOLIO_GAUGE_MIN} stores with values for a metric before its gauge can draw. Platform anonymized peers are not wired yet.`,
    leaderboard,
    peerMetrics,
    playbooks,
  };
}
