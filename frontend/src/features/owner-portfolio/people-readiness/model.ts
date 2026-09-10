/**
 * People & Readiness types + thin API mapper.
 * All tab data comes from GET /api/owner/people-readiness (LMS-backed).
 * No seeded / estimated people rows on the client.
 */

export type ReadinessBand = 'green' | 'yellow' | 'red';
export type GroupByMode = 'store' | 'region';

export type RepReadinessRow = {
  id: string;
  name: string;
  store: string;
  region: string;
  /** Days since Hatch enrollment (program tenure), not HR hire date. */
  tenureDays: number;
  band: ReadinessBand;
  weakObjectionCategories: string[];
  pinpointer: string;
  quizScore: number | null;
  source: 'signal' | 'estimate';
};

export type DistributionBucket = {
  key: string;
  label: string;
  green: number;
  yellow: number;
  red: number;
  total: number;
  greenPct: number;
  yellowPct: number;
  redPct: number;
};

export type BenchSeverity = 'critical' | 'high' | 'ok';

export type BenchKeyRep = {
  name: string;
  role: string;
};

export type BenchRoleCoverage = {
  role: string;
  backupCount: number;
};

export type BenchStrengthRow = {
  store: string;
  brand: string;
  city: string;
  state: string;
  region: string;
  keyReps: BenchKeyRep[];
  keyRepsAtRisk: string[];
  roleCoverage: BenchRoleCoverage[];
  avgBackupDepth: number;
  backupReadyCount: number;
  coverageGapDays: number;
  exposure: boolean;
  severity: BenchSeverity;
  readinessLabel: 'None' | 'Marginal' | 'Good';
  riskFlag: 'Red exposure' | 'High risk' | 'Covered';
};

export const REGION_CODE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  DC: 'Washington DC',
  ON: 'Ontario',
  BC: 'British Columbia',
  AB: 'Alberta',
  QC: 'Quebec',
};

export function deriveBenchSeverity(backupCount: number, coverageGapDays: number): BenchSeverity {
  if (backupCount === 0 && coverageGapDays > 21) return 'critical';
  if (backupCount <= 1 && coverageGapDays > 14) return 'high';
  return 'ok';
}

export function severityRank(severity: BenchSeverity): number {
  if (severity === 'critical') return 0;
  if (severity === 'high') return 1;
  return 2;
}

export type RampCohortPoint = {
  day: number;
  cohortScore: number;
  benchmarkScore: number;
};

export type RampRepRow = {
  id: string;
  name: string;
  store: string;
  startDate: string;
  cohortMonth: string;
  currentModule: number;
  totalModules: number;
  projectedDaysToCert: number;
  actualDaysToCert: number | null;
  readinessScore: number;
};

const RAMP_CURVE_DAYS = [0, 8, 15, 23, 30, 38, 45, 53, 60, 68, 75, 83, 90] as const;

function daysSinceIso(isoDate: string): number {
  const start = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.round((Date.now() - start.getTime()) / 86_400_000));
}

/**
 * Rebuilds the 0–90d ramp curve for a filtered hire set using LMS readiness scores.
 * Benchmark pace ≈ median projected/actual cert days in the filtered set.
 */
export function buildRampCurveForReps(
  reps: RampRepRow[],
  historicalDaysToCert: number | null = null,
): RampCohortPoint[] {
  const benchmarkDays = historicalDaysToCert && historicalDaysToCert > 0
    ? historicalDaysToCert
    : 60;

  const benchmark = (day: number) =>
    Math.min(96, Math.round((100 * day) / benchmarkDays));

  if (reps.length === 0) {
    return RAMP_CURVE_DAYS.map((day) => ({
      day,
      cohortScore: 0,
      benchmarkScore: benchmark(day),
    }));
  }

  return RAMP_CURVE_DAYS.map((day) => {
    const scores = reps.map((r) => {
      const tenure = Math.max(daysSinceIso(r.startDate), 1);
      const ready = r.readinessScore;
      if (day <= tenure) return ready * (day / tenure);
      return ready;
    });
    const avg = scores.reduce((s, v) => s + v, 0) / scores.length;
    return {
      day,
      cohortScore: Math.round(avg),
      benchmarkScore: benchmark(day),
    };
  });
}

export type TurnoverRiskRow = {
  id: string;
  name: string;
  store: string;
  riskScore: number;
  contributingFactors: string[];
  suggestedAction: string;
};

export type RetentionBandPoint = {
  band: string;
  avgTenureDays: number;
  sampleSize: number;
};

export type ConfidenceCompetenceRow = {
  id: string;
  name: string;
  store: string;
  /** Avg quiz score (knowledge). */
  confidence: number;
  /** Avg call / milestone score (demonstrated competence). */
  competence: number;
  gapSize: number;
  flagged: boolean;
};

export type PerformanceTrendPoint = {
  date: string;
  readinessScore: number;
  performanceScore: number;
  quizScore: number | null;
  callScore: number | null;
  completionPace: number;
  roleplayPassRate: number | null;
};

export type PerformanceTrendRep = {
  id: string;
  name: string;
  store: string;
  direction: 'improving' | 'declining' | 'stable';
  change: number;
  points: PerformanceTrendPoint[];
};

export type PeopleReadinessModel = {
  groupName: string;
  activeBranch: { id: string; name: string } | null;
  stores: string[];
  regions: string[];
  reps: RepReadinessRow[];
  distributionByStore: DistributionBucket[];
  distributionByRegion: DistributionBucket[];
  portfolioMix: { green: number; yellow: number; red: number; total: number };
  bench: BenchStrengthRow[];
  rampCurve: RampCohortPoint[];
  rampReps: RampRepRow[];
  historicalAvgDaysToCert: number | null;
  turnover: TurnoverRiskRow[];
  retentionCorrelation: RetentionBandPoint[];
  confidenceGap: ConfidenceCompetenceRow[];
  performanceTrends: PerformanceTrendRep[];
};

export function regionDisplayName(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (REGION_CODE_NAMES[upper]) return REGION_CODE_NAMES[upper]!;
  return raw;
}

function asBand(raw: string): ReadinessBand {
  if (raw === 'red' || raw === 'yellow' || raw === 'green') return raw;
  return 'yellow';
}

function asSeverity(raw: string): BenchSeverity {
  if (raw === 'critical' || raw === 'high' || raw === 'ok') return raw;
  return 'ok';
}

function asReadinessLabel(raw: string): BenchStrengthRow['readinessLabel'] {
  if (raw === 'None' || raw === 'Marginal' || raw === 'Good') return raw;
  return 'Marginal';
}

function asRiskFlag(raw: string): BenchStrengthRow['riskFlag'] {
  if (raw === 'Red exposure' || raw === 'High risk' || raw === 'Covered') return raw;
  return 'High risk';
}

/** Maps GET /api/owner/people-readiness JSON into the UI model. */
export function mapPeopleReadiness(api: {
  groupName: string;
  activeBranch: { id: string; name: string } | null;
  stores: string[];
  regions: string[];
  reps: Array<{
    id: string;
    name: string;
    store: string;
    region: string;
    tenureDays: number;
    band: string;
    weakObjectionCategories: string[];
    pinpointer: string;
    quizScore: number | null;
    source?: string;
  }>;
  distributionByStore: DistributionBucket[];
  distributionByRegion: DistributionBucket[];
  portfolioMix: {
    green: number;
    yellow: number;
    red: number;
    total: number;
  };
  bench: Array<{
    store: string;
    brand: string;
    city: string;
    state: string;
    region: string;
    keyReps: BenchKeyRep[];
    keyRepsAtRisk: string[];
    roleCoverage: BenchRoleCoverage[];
    avgBackupDepth: number;
    backupReadyCount: number;
    coverageGapDays: number;
    exposure: boolean;
    severity: string;
    readinessLabel: string;
    riskFlag: string;
  }>;
  rampCurve: RampCohortPoint[];
  rampReps: RampRepRow[];
  historicalAvgDaysToCert: number | null;
  turnover: TurnoverRiskRow[];
  retentionCorrelation: RetentionBandPoint[];
  confidenceGap: ConfidenceCompetenceRow[];
  performanceTrends: PerformanceTrendRep[];
}): PeopleReadinessModel {
  return {
    groupName: api.groupName,
    activeBranch: api.activeBranch
      ? { id: String(api.activeBranch.id), name: api.activeBranch.name }
      : null,
    stores: api.stores ?? [],
    regions: api.regions ?? [],
    reps: (api.reps ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      store: r.store,
      region: r.region,
      tenureDays: r.tenureDays,
      band: asBand(r.band),
      weakObjectionCategories: r.weakObjectionCategories ?? [],
      pinpointer: r.pinpointer,
      quizScore: r.quizScore,
      source: r.source === 'estimate' ? 'estimate' : 'signal',
    })),
    distributionByStore: api.distributionByStore ?? [],
    distributionByRegion: api.distributionByRegion ?? [],
    portfolioMix: {
      green: api.portfolioMix?.green ?? 0,
      yellow: api.portfolioMix?.yellow ?? 0,
      red: api.portfolioMix?.red ?? 0,
      total: api.portfolioMix?.total ?? 0,
    },
    bench: (api.bench ?? []).map((b) => ({
      ...b,
      severity: asSeverity(b.severity),
      readinessLabel: asReadinessLabel(b.readinessLabel),
      riskFlag: asRiskFlag(b.riskFlag),
    })),
    rampCurve: api.rampCurve ?? [],
    rampReps: api.rampReps ?? [],
    historicalAvgDaysToCert: api.historicalAvgDaysToCert ?? null,
    turnover: api.turnover ?? [],
    retentionCorrelation: api.retentionCorrelation ?? [],
    confidenceGap: api.confidenceGap ?? [],
    performanceTrends: api.performanceTrends ?? [],
  };
}
