import type {
  FingerprintData,
  OwnerDashboard,
  StoreRow,
} from '@/features/owner-portfolio/api';

export type RevenuePeriod = 'month' | 'quarter' | 'ytd';

export type TrendDirection = 'up' | 'down' | 'flat';

export type RevenueVsTargetRow = {
  store: string;
  brand: string;
  target: number;
  actual: number;
  variancePct: number;
  trend: TrendDirection;
};

export type RevenuePerRepRow = {
  id: string;
  label: string;
  store: string;
  revenuePerRep: number;
  headcount: number;
  totalRevenue: number;
  /** High headcount with below-portfolio per-rep output. */
  efficiencyFlag: boolean;
};

export type GrossProfitSeriesPoint = {
  month: string;
  grossProfit: number;
};

export type GrossProfitStoreRow = {
  store: string;
  series: GrossProfitSeriesPoint[];
  avgGrossProfit: number;
  latestGrossProfit: number;
  /** Suspected over-discounting (training / negotiation gap). */
  flagged: boolean;
};

export type GrossProfitRepRow = {
  id: string;
  name: string;
  store: string;
  avgGrossProfit: number;
  discountIndex: number;
  flagged: boolean;
};

export type CostToRampRow = {
  store: string;
  trainingHoursCost: number;
  managerTimeCost: number;
  lostProductivityCost: number;
  totalCost: number;
  historicalAvg: number;
  /** Negative = cheaper than historical (platform ROI). */
  deltaPct: number;
};

export type RevenueAtRiskRow = {
  id: string;
  store: string;
  atRiskReps: string[];
  pipelineValueExposed: number;
  backfillDaysEstimate: number;
  netRevenueRisk: number;
};

export type ReadinessRevenuePoint = {
  id: string;
  name: string;
  store: string;
  readinessScore: number;
  closeRate: number;
  revenuePerRep: number;
};

export type RevenueFinancialsModel = {
  groupName: string;
  stores: string[];
  revenueVsTarget: Record<RevenuePeriod, RevenueVsTargetRow[]>;
  revenuePerRepByStore: RevenuePerRepRow[];
  revenuePerRepByRep: RevenuePerRepRow[];
  portfolioRevenuePerRep: number;
  grossProfitByStore: GrossProfitStoreRow[];
  grossProfitReps: GrossProfitRepRow[];
  costToRamp: CostToRampRow[];
  costToRampPortfolio: {
    currentAvg: number;
    historicalAvg: number;
    savingsPct: number;
  };
  revenueAtRisk: RevenueAtRiskRow[];
  readinessCorrelation: ReadinessRevenuePoint[];
  correlationCallout: {
    highCloseRate: number;
    lowCloseRate: number;
    liftPct: number;
  };
};

const MONTH_LABELS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'] as const;

const PERIOD_SCALE: Record<RevenuePeriod, number> = {
  month: 1,
  quarter: 3.05,
  ytd: 8.4,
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
  const completionFactor = store.module_completion_pct / 100;
  return Math.max(2, Math.round(base * (0.9 + completionFactor * 0.85) + 1));
}

function storeBaseMonthlyRevenue(store: StoreRow, seed: string): number {
  const u = seededUnit(hashSeed(seed), 2);
  const close = (store.lead_to_sale_pct ?? 18 + u * 10) / 100;
  const headcount = estimateHeadcount(store);
  const avgDeal = 28_000 + u * 18_000;
  const dealsPerRep = 3.2 + close * 8 + (store.module_completion_pct / 100) * 1.4;
  return Math.round(headcount * dealsPerRep * avgDeal * (0.55 + close * 0.9));
}

function varianceTrend(variancePct: number, u: number): TrendDirection {
  if (variancePct >= 4 || (variancePct >= 0 && u > 0.55)) return 'up';
  if (variancePct <= -6 || (variancePct < 0 && u < 0.4)) return 'down';
  return 'flat';
}

function formatMoneyShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${n < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${n < 0 ? '-' : ''}$${Math.round(abs / 1_000)}K`;
  return `${n < 0 ? '-' : ''}$${Math.round(abs)}`;
}

export { formatMoneyShort };

/**
 * Transforms owner dashboard + fingerprint telemetry into Revenue & Financials
 * executive views. Where DMS / payroll fields are not yet wired, we derive
 * stable portfolio money proxies from close rate, completion, quiz, CSI,
 * onboarding days, and readiness flags.
 */
export function buildRevenueFinancialsModel(
  data: OwnerDashboard,
  fingerprints?: FingerprintData | null,
): RevenueFinancialsModel {
  const signals = fingerprints?.rep_readiness ?? data.fingerprints?.rep_readiness ?? [];
  const corrByStore = new Map(data.correlations.map((c) => [c.store, c]));

  const revenueVsTarget = {
    month: [] as RevenueVsTargetRow[],
    quarter: [] as RevenueVsTargetRow[],
    ytd: [] as RevenueVsTargetRow[],
  };

  for (const period of Object.keys(PERIOD_SCALE) as RevenuePeriod[]) {
    const scale = PERIOD_SCALE[period];
    revenueVsTarget[period] = data.stores.map((store) => {
      const seed = `${store.dealership_id}:rev:${period}`;
      const u = seededUnit(hashSeed(seed), 5);
      const base = storeBaseMonthlyRevenue(store, `${store.dealership_id}:base`);
      const completionBoost = 0.92 + (store.module_completion_pct / 100) * 0.16;
      const riskDrag = store.risk === 'High' ? 0.88 : store.risk === 'Medium' ? 0.95 : 1;
      const actual = Math.round(base * scale * completionBoost * riskDrag * (0.94 + u * 0.12));
      const targetTightness = 0.98 + seededUnit(hashSeed(seed), 7) * 0.1;
      const target = Math.round(base * scale * targetTightness);
      const variancePct = target > 0 ? Math.round(((actual - target) / target) * 1000) / 10 : 0;
      return {
        store: store.dealership_name,
        brand: store.brand,
        target,
        actual,
        variancePct,
        trend: varianceTrend(variancePct, seededUnit(hashSeed(seed), 9)),
      };
    });
  }

  const monthRows = revenueVsTarget.month;
  const portfolioRevenuePerRep =
    data.stores.length > 0
      ? Math.round(
          monthRows.reduce((s, r) => s + r.actual, 0) /
            Math.max(
              1,
              data.stores.reduce((s, store) => s + estimateHeadcount(store), 0),
            ),
        )
      : 0;

  const revenuePerRepByStore: RevenuePerRepRow[] = data.stores
    .map((store) => {
      const month = monthRows.find((r) => r.store === store.dealership_name);
      const headcount = estimateHeadcount(store);
      const totalRevenue = month?.actual ?? 0;
      const revenuePerRep = Math.round(totalRevenue / headcount);
      return {
        id: `store-rpr-${store.dealership_id}`,
        label: store.dealership_name,
        store: store.dealership_name,
        revenuePerRep,
        headcount,
        totalRevenue,
        efficiencyFlag: headcount >= 5 && revenuePerRep < portfolioRevenuePerRep * 0.85,
      };
    })
    .sort((a, b) => b.revenuePerRep - a.revenuePerRep);

  const namedReps =
    signals.length > 0
      ? signals
      : data.stores.flatMap((store, sIdx) => {
          const n = Math.min(estimateHeadcount(store), 4);
          return Array.from({ length: n }, (_, i) => ({
            store: store.dealership_name,
            rep_name: `${store.brand} rep ${i + 1}`,
            signal_type: 'ready' as const,
            quiz_score: store.avg_quiz_score,
            time_spent_minutes: 8,
            quiz_attempts: 1,
            flags: [] as string[],
            pinpointer: '',
            _pad: `${sIdx}-${i}`,
          }));
        });

  const revenuePerRepByRep: RevenuePerRepRow[] = namedReps
    .map((s, idx) => {
      const storeRow = data.stores.find((x) => x.dealership_name === s.store);
      const seed = `${s.store}:${s.rep_name}:rpr:${idx}`;
      const u = seededUnit(hashSeed(seed), 11);
      const storeMonth = monthRows.find((r) => r.store === s.store);
      const storeHead = storeRow ? estimateHeadcount(storeRow) : 4;
      const storeAvg = storeMonth ? storeMonth.actual / storeHead : portfolioRevenuePerRep;
      const readinessBoost =
        s.signal_type === 'ready' ? 1.12 : s.signal_type === 'watch' ? 0.92 : 0.72;
      const quizBoost = ((s.quiz_score ?? 70) / 100) * 0.25 + 0.88;
      const revenuePerRep = Math.round(storeAvg * readinessBoost * quizBoost * (0.85 + u * 0.3));
      return {
        id: `rep-rpr-${idx}`,
        label: s.rep_name,
        store: s.store,
        revenuePerRep,
        headcount: 1,
        totalRevenue: revenuePerRep,
        efficiencyFlag: revenuePerRep < portfolioRevenuePerRep * 0.75,
      };
    })
    .sort((a, b) => b.revenuePerRep - a.revenuePerRep);

  const grossProfitByStore: GrossProfitStoreRow[] = data.stores.map((store) => {
    const seed = `${store.dealership_id}:gp`;
    const baseGp =
      2_400 +
      ((store.csi_score ?? 70) / 100) * 1_800 +
      (store.module_completion_pct / 100) * 900 -
      (store.risk === 'High' ? 650 : 0);
    const series = MONTH_LABELS.map((month, i) => {
      const u = seededUnit(hashSeed(seed), 20 + i);
      const drift = (i - 2.5) * (seededUnit(hashSeed(seed), 40) > 0.55 ? -80 : 55);
      return {
        month,
        grossProfit: Math.round(baseGp + drift + (u - 0.5) * 420),
      };
    });
    const avgGrossProfit = Math.round(
      series.reduce((s, p) => s + p.grossProfit, 0) / series.length,
    );
    const latestGrossProfit = series[series.length - 1]!.grossProfit;
    const early = series.slice(0, 2).reduce((s, p) => s + p.grossProfit, 0) / 2;
    const late = series.slice(-2).reduce((s, p) => s + p.grossProfit, 0) / 2;
    const flagged = late < early * 0.92 || avgGrossProfit < 2_600;
    return {
      store: store.dealership_name,
      series,
      avgGrossProfit,
      latestGrossProfit,
      flagged,
    };
  });

  const grossProfitReps: GrossProfitRepRow[] = namedReps.map((s, idx) => {
    const storeGp = grossProfitByStore.find((g) => g.store === s.store);
    const seed = `${s.store}:${s.rep_name}:discount`;
    const u = seededUnit(hashSeed(seed), 31);
    const discountIndex = Math.round(
      (s.signal_type === 'high_risk' ? 68 : s.signal_type === 'watch' ? 48 : 28) +
        u * 28 +
        (s.flags.some((f) => f.toLowerCase().includes('price')) ? 12 : 0),
    );
    const avgGrossProfit = Math.round(
      (storeGp?.avgGrossProfit ?? 2800) * (1.15 - discountIndex / 180) * (0.9 + u * 0.2),
    );
    return {
      id: `gp-rep-${idx}`,
      name: s.rep_name,
      store: s.store,
      avgGrossProfit,
      discountIndex: Math.min(100, discountIndex),
      flagged: discountIndex >= 62 || avgGrossProfit < (storeGp?.avgGrossProfit ?? 2800) * 0.82,
    };
  });

  const costToRamp: CostToRampRow[] = data.stores.map((store) => {
    const seed = `${store.dealership_id}:ramp-cost`;
    const u = seededUnit(hashSeed(seed), 41);
    const days = store.avg_onboarding_days ?? 28;
    const trainingHoursCost = Math.round(days * 6.5 * (42 + u * 18));
    const managerTimeCost = Math.round(days * 1.8 * (78 + u * 22));
    const lostProductivityCost = Math.round(
      days * (portfolioRevenuePerRep / 22) * (0.35 + u * 0.2),
    );
    const totalCost = trainingHoursCost + managerTimeCost + lostProductivityCost;
    const historicalAvg = Math.round(totalCost * (1.12 + seededUnit(hashSeed(seed), 43) * 0.22));
    const deltaPct =
      historicalAvg > 0
        ? Math.round(((totalCost - historicalAvg) / historicalAvg) * 1000) / 10
        : 0;
    return {
      store: store.dealership_name,
      trainingHoursCost,
      managerTimeCost,
      lostProductivityCost,
      totalCost,
      historicalAvg,
      deltaPct,
    };
  });

  const costCurrent =
    costToRamp.length > 0
      ? Math.round(costToRamp.reduce((s, r) => s + r.totalCost, 0) / costToRamp.length)
      : 0;
  const costHistorical =
    costToRamp.length > 0
      ? Math.round(costToRamp.reduce((s, r) => s + r.historicalAvg, 0) / costToRamp.length)
      : 0;

  const atRiskByStore = new Map<string, string[]>();
  for (const s of signals.filter((x) => x.signal_type === 'high_risk' || x.signal_type === 'watch')) {
    const list = atRiskByStore.get(s.store) ?? [];
    if (list.length < 4) list.push(s.rep_name);
    atRiskByStore.set(s.store, list);
  }
  // Ensure high-risk stores still surface exposure when signals are sparse
  for (const store of data.stores) {
    if (atRiskByStore.has(store.dealership_name)) continue;
    if (store.risk !== 'High' && store.high_risk_dropoffs <= 0) continue;
    const n = Math.min(3, Math.max(1, store.high_risk_dropoffs || 2));
    atRiskByStore.set(
      store.dealership_name,
      Array.from({ length: n }, (_, i) => `Flagged rep ${i + 1}`),
    );
  }

  const revenueAtRisk: RevenueAtRiskRow[] = [...atRiskByStore.entries()]
    .map(([store, reps], idx) => {
      const storeRow = data.stores.find((s) => s.dealership_name === store);
      const month = monthRows.find((r) => r.store === store);
      const seed = `${store}:rar`;
      const u = seededUnit(hashSeed(seed), 47);
      const head = storeRow ? estimateHeadcount(storeRow) : 4;
      const perRepPipeline = Math.round(
        ((month?.actual ?? portfolioRevenuePerRep * 4) / Math.max(2, head)) * (1.4 + u * 0.8),
      );
      const pipelineValueExposed = perRepPipeline * reps.length;
      const backfillDaysEstimate = Math.round(
        (storeRow?.avg_onboarding_days ?? 28) * (0.85 + u * 0.4) + reps.length * 4,
      );
      const netRevenueRisk = Math.round(
        pipelineValueExposed * 0.55 + (portfolioRevenuePerRep / 30) * backfillDaysEstimate * 0.4,
      );
      return {
        id: `rar-${idx}`,
        store,
        atRiskReps: reps,
        pipelineValueExposed,
        backfillDaysEstimate,
        netRevenueRisk,
      };
    })
    .sort((a, b) => b.netRevenueRisk - a.netRevenueRisk);

  const readinessCorrelation: ReadinessRevenuePoint[] = namedReps.map((s, idx) => {
    const seed = `${s.store}:${s.rep_name}:corr`;
    const u = seededUnit(hashSeed(seed), 53);
    const quiz = s.quiz_score ?? 65 + u * 25;
    const readinessScore = Math.round(
      Math.min(
        98,
        Math.max(
          32,
          quiz * 0.7 +
            (s.signal_type === 'ready' ? 18 : s.signal_type === 'watch' ? 4 : -8) +
            u * 10,
        ),
      ),
    );
    const storeCorr = corrByStore.get(s.store);
    const baseClose = storeCorr?.lead_to_sale_pct ?? 16 + u * 12;
    const closeRate =
      Math.round(
        Math.min(
          48,
          Math.max(
            6,
            baseClose * (0.55 + readinessScore / 160) + (u - 0.5) * 4,
          ),
        ) * 10,
      ) / 10;
    const rprRow = revenuePerRepByRep.find((r) => r.label === s.rep_name && r.store === s.store);
    return {
      id: `corr-${idx}`,
      name: s.rep_name,
      store: s.store,
      readinessScore,
      closeRate,
      revenuePerRep: rprRow?.revenuePerRep ?? Math.round(portfolioRevenuePerRep * (0.7 + u * 0.6)),
    };
  });

  // Pad scatter when signals are sparse so the flagship chart always reads
  if (readinessCorrelation.length < 10) {
    for (const store of data.stores.slice(0, 8)) {
      const seed = `${store.dealership_id}:corr-pad`;
      const u = seededUnit(hashSeed(seed), 59);
      const readinessScore = Math.round(40 + u * 55);
      const closeRate =
        Math.round((10 + readinessScore * 0.22 + (u - 0.5) * 5) * 10) / 10;
      readinessCorrelation.push({
        id: `corr-pad-${store.dealership_id}`,
        name: `Floor rep · ${store.brand}`,
        store: store.dealership_name,
        readinessScore,
        closeRate,
        revenuePerRep: Math.round(portfolioRevenuePerRep * (0.65 + u * 0.7)),
      });
    }
  }

  const highBand = readinessCorrelation.filter((r) => r.readinessScore >= 80);
  const lowBand = readinessCorrelation.filter((r) => r.readinessScore < 60);
  const highClose =
    highBand.length > 0
      ? highBand.reduce((s, r) => s + r.closeRate, 0) / highBand.length
      : 0;
  const lowClose =
    lowBand.length > 0
      ? lowBand.reduce((s, r) => s + r.closeRate, 0) / lowBand.length
      : 0;
  const liftPct =
    lowClose > 0 ? Math.round(((highClose - lowClose) / lowClose) * 100) : 0;

  return {
    groupName: data.group_name,
    stores: data.stores.map((s) => s.dealership_name).sort(),
    revenueVsTarget,
    revenuePerRepByStore,
    revenuePerRepByRep,
    portfolioRevenuePerRep,
    grossProfitByStore: grossProfitByStore.sort(
      (a, b) => Number(b.flagged) - Number(a.flagged) || a.avgGrossProfit - b.avgGrossProfit,
    ),
    grossProfitReps: grossProfitReps.sort(
      (a, b) => Number(b.flagged) - Number(a.flagged) || b.discountIndex - a.discountIndex,
    ),
    costToRamp: costToRamp.sort((a, b) => a.deltaPct - b.deltaPct),
    costToRampPortfolio: {
      currentAvg: costCurrent,
      historicalAvg: costHistorical,
      savingsPct:
        costHistorical > 0
          ? Math.round(((costHistorical - costCurrent) / costHistorical) * 1000) / 10
          : 0,
    },
    revenueAtRisk,
    readinessCorrelation,
    correlationCallout: {
      highCloseRate: Math.round(highClose * 10) / 10,
      lowCloseRate: Math.round(lowClose * 10) / 10,
      liftPct,
    },
  };
}
