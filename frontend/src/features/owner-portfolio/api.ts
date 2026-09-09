import { api } from '@/lib/api/authFetch';

export type Dealership = {
  id: string;
  name: string;
  brand: string | null;
  location_name: string | null;
  location_city: string | null;
  location_region: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  kind: string;
  is_active: boolean;
};

export type StoreRow = {
  dealership_id: string;
  dealership_name: string;
  brand: string;
  active_new_hires: number;
  avg_onboarding_days: number | null;
  module_completion_pct: number;
  avg_quiz_score: number | null;
  high_risk_dropoffs: number;
  risk: string;
  lead_to_sale_pct: number | null;
  csi_score: number | null;
  dna_completion_pct?: number | null;
};

// ─── 2029 Fingerprint signal types ─────────────────────────────────────────

export type RepReadinessSignal = {
  store: string;
  rep_name: string;
  signal_type: 'high_risk' | 'watch' | 'ready';
  quiz_score: number | null;
  time_spent_minutes: number;
  quiz_attempts: number;
  flags: string[];
  pinpointer: string;
};

export type ManagerFrictionSignal = {
  store: string;
  manager_name: string;
  signal_type: 'bottleneck' | 'watch' | 'ok';
  pending_tasks: number;
  oldest_pending_hours: number | null;
  ramp_delay_days: number;
  pinpointer: string;
};

export type ProductGapSignal = {
  store: string;
  brand: string;
  signal_type: 'critical' | 'watch' | 'aligned';
  inventory_change_pct: number;
  training_completion_pct: number;
  gap_score: number;
  pinpointer: string;
};

export type FingerprintData = {
  rep_readiness: RepReadinessSignal[];
  manager_friction: ManagerFrictionSignal[];
  product_gaps: ProductGapSignal[];
};

// ─── Dashboard response ──────────────────────────────────────────────────────

export type OwnerDashboard = {
  group_name: string;
  active_unit_id: string | null;
  dealerships: Dealership[];
  macro: {
    onboarding_velocity_by_brand: Record<string, number>;
    network_compliance_pct: number;
    active_onboardees: number;
  };
  stores: StoreRow[];
  bottlenecks: {
    module_title: string;
    slowest_store: string;
    extra_days_vs_peers: number;
    message: string;
  }[];
  correlations: {
    store: string;
    onboarding_days: number | null;
    quiz_score: number | null;
    lead_to_sale_pct: number | null;
    csi_score: number | null;
  }[];
  fallback: {
    video_stores_completion_pct: number;
    fallback_stores_completion_pct: number;
    note: string;
  };
  manager_lag: {
    dealership_name: string;
    pending_reviews: number;
    oldest_pending_hours: number | null;
    lag_label: string;
  }[];
  announcements: { id: string; title: string; body: string; created_at: string }[];
  fingerprints?: FingerprintData;
};

export type OwnerManager = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  organization_id: string | null;
};

export async function listDealerships() {
  return api.get<Dealership[]>('/api/owner/dealerships');
}

export async function listOwnerManagers() {
  return api.get<OwnerManager[]>('/api/owner/managers');
}

export async function selectDealership(unitId: string) {
  return api.post<{ unit_id: string }>('/api/owner/active-dealership', { unit_id: unitId });
}

export async function fetchOwnerDashboard() {
  return api.get<OwnerDashboard>('/api/owner/dashboard');
}

export type PeopleReadinessApi = {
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
  distributionByStore: Array<{
    key: string;
    label: string;
    green: number;
    yellow: number;
    red: number;
    total: number;
    greenPct: number;
    yellowPct: number;
    redPct: number;
  }>;
  distributionByRegion: Array<{
    key: string;
    label: string;
    green: number;
    yellow: number;
    red: number;
    total: number;
    greenPct: number;
    yellowPct: number;
    redPct: number;
  }>;
  portfolioMix: {
    green: number;
    yellow: number;
    red: number;
    total: number;
    greenPct?: number;
    yellowPct?: number;
    redPct?: number;
  };
  bench: Array<{
    store: string;
    brand: string;
    city: string;
    state: string;
    region: string;
    keyReps: Array<{ name: string; role: string }>;
    keyRepsAtRisk: string[];
    roleCoverage: Array<{ role: string; backupCount: number }>;
    avgBackupDepth: number;
    backupReadyCount: number;
    coverageGapDays: number;
    exposure: boolean;
    severity: string;
    readinessLabel: string;
    riskFlag: string;
  }>;
  rampCurve: Array<{ day: number; cohortScore: number; benchmarkScore: number }>;
  rampReps: Array<{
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
  }>;
  turnover: Array<{
    id: string;
    name: string;
    store: string;
    riskScore: number;
    contributingFactors: string[];
    suggestedAction: string;
  }>;
  retentionCorrelation: Array<{
    band: string;
    avgTenureDays: number;
    sampleSize: number;
  }>;
  confidenceGap: Array<{
    id: string;
    name: string;
    store: string;
    confidence: number;
    competence: number;
    gapSize: number;
    flagged: boolean;
  }>;
};

export async function fetchPeopleReadiness() {
  return api.get<PeopleReadinessApi>('/api/owner/people-readiness');
}

export type CoachingActionsApi = import('@/features/owner-portfolio/coaching-actions/model').CoachingActionsApi;

export async function fetchCoachingActions() {
  return api.get<CoachingActionsApi>('/api/owner/coaching-actions');
}

export async function createDealership(body: {
  name: string;
  brand?: string;
  location_city?: string;
  location_region?: string;
  location_name?: string;
}) {
  return api.post<Dealership>('/api/owner/dealerships', body);
}

export async function fetchFingerprints() {
  return api.get<FingerprintData>('/api/owner/fingerprints');
}

export async function postOwnerAnnouncement(title: string, body: string) {
  return api.post('/api/owner/announcements', { title, body });
}

export async function remindSlowStores() {
  return api.post<{ notified: number }>('/api/owner/reminders', { below_completion_pct: 75 });
}

export function ownerReportUrl() {
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  return `${base}/api/owner/report.csv`;
}
