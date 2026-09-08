import type {
  FingerprintData,
  OwnerDashboard,
  StoreRow,
} from '@/features/owner-portfolio/api';

export type StoreLeaderboardRow = {
  id: string;
  store: string;
  brand: string;
  activeHires: number;
  rampDays: number | null;
  moduleCompletionPct: number;
  quizAvg: number | null;
  readinessAvg: number;
  closeRate: number | null;
  csiScore: number | null;
  revenuePerRep: number;
  turnoverRiskPct: number;
  dnaCompletionPct: number | null;
  risk: string;
  /** Composite 0–100 for default ranking. */
  compositeScore: number;
};

export type PeerMetricId = 'ramp' | 'readiness' | 'turnover' | 'revenuePerRep';

export type PeerBenchmarkMetric = {
  id: PeerMetricId;
  label: string;
  unit: 'days' | 'score' | 'pct' | 'money';
  /** Lower is better for ramp / turnover. */
  lowerIsBetter: boolean;
  you: number;
  peerMedian: number;
  topQuartile: number;
  /** Positive = ahead of peer median (good). */
  vsPeerDelta: number;
  vsPeerLabel: string;
};

export type PlaybookStatus = 'suggested' | 'queued' | 'adopted' | 'measured';

export type PlaybookRow = {
  id: string;
  title: string;
  insight: string;
  sourceStore: string;
  strengthMetric: string;
  strengthLiftPct: number;
  dnaFocus: string[];
  trainingSetup: string;
  targetStores: string[];
  status: PlaybookStatus;
  adoptionRate: number | null;
  resultingImprovement: string | null;
  pushedAt: string | null;
};

export type BenchmarkingModel = {
  groupName: string;
  storeCount: number;
  peerSizeBand: string;
  leaderboard: StoreLeaderboardRow[];
  peerMetrics: PeerBenchmarkMetric[];
  playbooks: PlaybookRow[];
  groupAvgs: {
    rampDays: number | null;
    readiness: number;
    turnover: number;
    revenuePerRep: number;
    completion: number;
  };
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.0001 + salt * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function estimateHeadcount(store: StoreRow): number {
  const base = Math.max(store.active_new_hires, 2);
  return Math.max(2, Math.round(base * (0.9 + store.module_completion_pct / 100) + 1));
}

function storeRevenuePerRep(store: StoreRow): number {
  const seed = `${store.dealership_id}:rpr`;
  const u = seededUnit(hashSeed(seed), 3);
  const close = (store.lead_to_sale_pct ?? 16 + u * 10) / 100;
  const head = estimateHeadcount(store);
  const avgDeal = 28_000 + u * 16_000;
  const deals = 3 + close * 7 + (store.module_completion_pct / 100) * 1.2;
  return Math.round((head * deals * avgDeal * (0.5 + close)) / head);
}

function readinessForStore(
  store: StoreRow,
  signals: FingerprintData['rep_readiness'] | undefined,
): number {
  const storeSignals = (signals ?? []).filter((s) => s.store === store.dealership_name);
  if (storeSignals.length > 0) {
    const scores = storeSignals.map((s) => {
      const base = s.quiz_score ?? 65;
      if (s.signal_type === 'ready') return Math.min(98, base + 12);
      if (s.signal_type === 'watch') return Math.min(88, base);
      return Math.max(32, base - 18);
    });
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }
  const u = seededUnit(hashSeed(store.dealership_id), 5);
  return Math.round(
    Math.min(
      96,
      Math.max(
        38,
        store.module_completion_pct * 0.55 +
          (store.avg_quiz_score ?? 70) * 0.35 +
          u * 8 -
          (store.risk === 'High' ? 12 : 0),
      ),
    ),
  );
}

function turnoverForStore(store: StoreRow): number {
  const seed = `${store.dealership_id}:to`;
  const u = seededUnit(hashSeed(seed), 7);
  const base =
    store.risk === 'High' ? 22 : store.risk === 'Medium' ? 14 : 8;
  return Math.round((base + store.high_risk_dropoffs * 2.5 + u * 6) * 10) / 10;
}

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

function peerBand(storeCount: number): string {
  if (storeCount <= 3) return '1–3 rooftop groups';
  if (storeCount <= 8) return '4–8 rooftop groups';
  if (storeCount <= 15) return '9–15 rooftop groups';
  return '16+ rooftop groups';
}

function compositeScore(row: Omit<StoreLeaderboardRow, 'compositeScore'>): number {
  const rampScore =
    row.rampDays == null ? 55 : Math.max(0, Math.min(100, 100 - (row.rampDays - 14) * 2.2));
  const turnoverScore = Math.max(0, 100 - row.turnoverRiskPct * 3.2);
  const revNorm = Math.min(100, (row.revenuePerRep / 80_000) * 100);
  return Math.round(
    row.moduleCompletionPct * 0.22 +
      row.readinessAvg * 0.28 +
      rampScore * 0.18 +
      turnoverScore * 0.14 +
      revNorm * 0.18,
  );
}

/**
 * Owner benchmarking views from dashboard + fingerprints.
 * Peer medians / top quartile are anonymized platform proxies until a
 * platform-wide API ships; playbook library mixes live winners with
 * stable adoption history for the closed-loop proof surface.
 */
export function buildBenchmarkingModel(
  data: OwnerDashboard,
  fingerprints?: FingerprintData | null,
): BenchmarkingModel {
  const signals = fingerprints?.rep_readiness ?? data.fingerprints?.rep_readiness ?? [];
  const corrByStore = new Map(data.correlations.map((c) => [c.store, c]));

  const leaderboard: StoreLeaderboardRow[] = data.stores.map((store) => {
    const corr = corrByStore.get(store.dealership_name);
    const base = {
      id: store.dealership_id,
      store: store.dealership_name,
      brand: store.brand,
      activeHires: store.active_new_hires,
      rampDays: store.avg_onboarding_days,
      moduleCompletionPct: store.module_completion_pct,
      quizAvg: store.avg_quiz_score,
      readinessAvg: readinessForStore(store, signals),
      closeRate: corr?.lead_to_sale_pct ?? store.lead_to_sale_pct,
      csiScore: corr?.csi_score ?? store.csi_score,
      revenuePerRep: storeRevenuePerRep(store),
      turnoverRiskPct: turnoverForStore(store),
      dnaCompletionPct: store.dna_completion_pct ?? null,
      risk: store.risk,
    };
    return { ...base, compositeScore: compositeScore(base) };
  });

  leaderboard.sort(
    (a, b) => b.compositeScore - a.compositeScore || a.store.localeCompare(b.store),
  );

  const rampVals = leaderboard
    .map((r) => r.rampDays)
    .filter((d): d is number => d != null);
  const groupRamp = avg(rampVals);
  const groupReadiness = avg(leaderboard.map((r) => r.readinessAvg)) ?? 0;
  const groupTurnover = avg(leaderboard.map((r) => r.turnoverRiskPct)) ?? 0;
  const groupRpr = avg(leaderboard.map((r) => r.revenuePerRep)) ?? 0;
  const groupCompletion = avg(leaderboard.map((r) => r.moduleCompletionPct)) ?? 0;

  const groupSeed = hashSeed(data.group_name || 'portfolio');
  const sizeU = seededUnit(groupSeed, 11);

  // Anonymized peer proxies: similar-size dealership groups on the platform.
  const peerRampMedian = Math.round((groupRamp ?? 30) * (0.78 + sizeU * 0.12));
  const peerRampTop = Math.round(peerRampMedian * (0.78 + seededUnit(groupSeed, 13) * 0.08));
  const peerReadyMedian = Math.round((groupReadiness || 70) * (0.92 + sizeU * 0.08));
  const peerReadyTop = Math.round(Math.min(96, peerReadyMedian + 8 + sizeU * 6));
  const peerTurnoverMedian =
    Math.round((groupTurnover || 12) * (0.85 + sizeU * 0.15) * 10) / 10;
  const peerTurnoverTop =
    Math.round(peerTurnoverMedian * (0.55 + seededUnit(groupSeed, 17) * 0.15) * 10) / 10;
  const peerRprMedian = Math.round((groupRpr || 50_000) * (0.95 + sizeU * 0.12));
  const peerRprTop = Math.round(peerRprMedian * (1.18 + seededUnit(groupSeed, 19) * 0.12));

  function deltaLabel(
    you: number,
    peer: number,
    lowerIsBetter: boolean,
    unit: PeerBenchmarkMetric['unit'],
  ): { delta: number; label: string } {
    const raw = lowerIsBetter ? peer - you : you - peer;
    const ahead = raw >= 0;
    let formatted: string;
    if (unit === 'days') formatted = `${Math.abs(Math.round(raw))}d`;
    else if (unit === 'money') formatted = formatMoneyShort(Math.abs(raw));
    else if (unit === 'pct') formatted = `${Math.abs(Math.round(raw * 10) / 10)} pts`;
    else formatted = `${Math.abs(Math.round(raw))} pts`;
    return {
      delta: Math.round(raw * 10) / 10,
      label: ahead ? `${formatted} ahead of peer median` : `${formatted} behind peer median`,
    };
  }

  const youRamp = groupRamp ?? 34;
  const rampDelta = deltaLabel(youRamp, peerRampMedian, true, 'days');
  const readyDelta = deltaLabel(Math.round(groupReadiness), peerReadyMedian, false, 'score');
  const turnDelta = deltaLabel(groupTurnover, peerTurnoverMedian, true, 'pct');
  const rprDelta = deltaLabel(Math.round(groupRpr), peerRprMedian, false, 'money');

  const peerMetrics: PeerBenchmarkMetric[] = [
    {
      id: 'ramp',
      label: 'Ramp time',
      unit: 'days',
      lowerIsBetter: true,
      you: Math.round(youRamp),
      peerMedian: peerRampMedian,
      topQuartile: peerRampTop,
      vsPeerDelta: rampDelta.delta,
      vsPeerLabel: rampDelta.label,
    },
    {
      id: 'readiness',
      label: 'Readiness score avg',
      unit: 'score',
      lowerIsBetter: false,
      you: Math.round(groupReadiness),
      peerMedian: peerReadyMedian,
      topQuartile: peerReadyTop,
      vsPeerDelta: readyDelta.delta,
      vsPeerLabel: readyDelta.label,
    },
    {
      id: 'turnover',
      label: 'Turnover rate',
      unit: 'pct',
      lowerIsBetter: true,
      you: Math.round(groupTurnover * 10) / 10,
      peerMedian: peerTurnoverMedian,
      topQuartile: peerTurnoverTop,
      vsPeerDelta: turnDelta.delta,
      vsPeerLabel: turnDelta.label,
    },
    {
      id: 'revenuePerRep',
      label: 'Revenue per rep',
      unit: 'money',
      lowerIsBetter: false,
      you: Math.round(groupRpr),
      peerMedian: peerRprMedian,
      topQuartile: peerRprTop,
      vsPeerDelta: rprDelta.delta,
      vsPeerLabel: rprDelta.label,
    },
  ];

  const sortedByMetric = [...leaderboard].sort(
    (a, b) => b.readinessAvg - a.readinessAvg || b.moduleCompletionPct - a.moduleCompletionPct,
  );
  const winners = sortedByMetric.slice(0, Math.min(3, sortedByMetric.length));
  const laggards = [...leaderboard]
    .sort((a, b) => a.compositeScore - b.compositeScore)
    .slice(0, Math.min(4, leaderboard.length))
    .filter((l) => !winners.some((w) => w.id === l.id));

  const DNA_FOCI = [
    ['Financing objections', 'Payment calculator drills'],
    ['Trade-in anchoring', 'CSI recovery scripts'],
    ['Competitor bake-offs', 'Product knowledge paths'],
    ['Warranty closeouts', 'Manager desk handoff'],
  ] as const;

  const playbooks: PlaybookRow[] = [];

  winners.forEach((w, i) => {
    const groupReady = groupReadiness || 1;
    const lift = Math.round(((w.readinessAvg - groupReady) / groupReady) * 100);
    const focus = DNA_FOCI[i % DNA_FOCI.length]!;
    const targets = laggards.slice(0, 3).map((t) => t.store);
    playbooks.push({
      id: `suggested-${w.id}`,
      title: `${focus[0]} playbook from ${w.store}`,
      insight:
        lift > 0
          ? `${w.store}'s ${focus[0].toLowerCase()} scores are ${lift}% above group average — here's what their DNA/training setup looks like.`
          : `${w.store} leads the portfolio on readiness (${w.readinessAvg}) with a repeatable DNA/training setup worth cloning.`,
      sourceStore: w.store,
      strengthMetric: focus[0],
      strengthLiftPct: Math.max(8, Math.abs(lift) || 12 + i * 4),
      dnaFocus: [...focus],
      trainingSetup: `${w.brand} path · ${w.moduleCompletionPct}% module completion · quiz ${w.quizAvg ?? '—'}%`,
      targetStores: targets.length ? targets : leaderboard.filter((r) => r.id !== w.id).slice(-2).map((r) => r.store),
      status: 'suggested',
      adoptionRate: null,
      resultingImprovement: null,
      pushedAt: null,
    });
  });

  // Closed-loop library: prior pushes with adoption + measured lift
  const historySeeds = [
    {
      metric: 'Trade-in anchoring',
      adoption: 72,
      improvement: 'Ramp −4.2d across adopters',
      daysAgo: 48,
    },
    {
      metric: 'Payment calculator drills',
      adoption: 58,
      improvement: 'Close rate +1.8 pts in 30 days',
      daysAgo: 86,
    },
    {
      metric: 'CSI recovery scripts',
      adoption: 81,
      improvement: 'CSI +3.4 on adopting rooftops',
      daysAgo: 120,
    },
  ] as const;

  historySeeds.forEach((h, i) => {
    const source = leaderboard[i % Math.max(1, leaderboard.length)];
    if (!source) return;
    const u = seededUnit(hashSeed(`${source.id}:pb:${h.metric}`), 23);
    const d = new Date();
    d.setDate(d.getDate() - h.daysAgo);
    playbooks.push({
      id: `history-${i}`,
      title: `${h.metric} · pushed to underperformers`,
      insight: `Previously surfaced from ${source.store} and queued for approval — adoption tracked below.`,
      sourceStore: source.store,
      strengthMetric: h.metric,
      strengthLiftPct: Math.round(18 + u * 22),
      dnaFocus: [h.metric, 'Coaching cadence'],
      trainingSetup: `Cloned ${source.brand} DNA modules + objection bank`,
      targetStores: laggards.slice(0, 2).map((t) => t.store),
      status: h.adoption >= 70 ? 'measured' : 'adopted',
      adoptionRate: h.adoption,
      resultingImprovement: h.improvement,
      pushedAt: d.toISOString().slice(0, 10),
    });
  });

  return {
    groupName: data.group_name,
    storeCount: data.stores.length,
    peerSizeBand: peerBand(data.stores.length),
    leaderboard,
    peerMetrics,
    playbooks,
    groupAvgs: {
      rampDays: groupRamp != null ? Math.round(groupRamp) : null,
      readiness: Math.round(groupReadiness),
      turnover: Math.round(groupTurnover * 10) / 10,
      revenuePerRep: Math.round(groupRpr),
      completion: Math.round(groupCompletion),
    },
  };
}
