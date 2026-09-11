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
  dna_setup_mode?: string | null;
  dna_assignee_email?: string | null;
  dna_completed_at?: string | null;
  dna_complete?: boolean;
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
  dealership_name?: string | null;
  courses_created?: number;
  courses_published?: number;
  courses_this_week?: number;
  enrollments_this_week?: number;
  pending_reviews?: number;
  oldest_pending_hours?: number | null;
  last_course_at?: string | null;
  focus?: string;
};

export async function listDealerships() {
  return api.get<Dealership[]>('/api/owner/dealerships');
}

export async function listOwnerManagers(opts?: { portfolio?: boolean }) {
  const qs = opts?.portfolio ? '?portfolio=true' : '';
  return api.get<OwnerManager[]>(`/api/owner/managers${qs}`);
}

export async function selectDealership(unitId: string | null) {
  return api.post<{ unit_id: string | null }>('/api/owner/active-dealership', {
    unit_id: unitId,
  });
}

export async function fetchOwnerDashboard(opts?: { portfolio?: boolean }) {
  const qs = opts?.portfolio ? '?portfolio=true' : '';
  return api.get<OwnerDashboard>(`/api/owner/dashboard${qs}`);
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
  historicalAvgDaysToCert: number | null;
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
  performanceTrends: Array<{
    id: string;
    name: string;
    store: string;
    direction: 'improving' | 'declining' | 'stable';
    change: number;
    points: Array<{
      date: string;
      readinessScore: number;
      performanceScore: number;
      quizScore: number | null;
      callScore: number | null;
      completionPace: number;
      roleplayPassRate: number | null;
    }>;
  }>;
};

export async function fetchPeopleReadiness() {
  return api.get<PeopleReadinessApi>('/api/owner/people-readiness');
}

export type CoachingActionsApi = import('@/features/owner-portfolio/coaching-actions/model').CoachingActionsApi;

export async function fetchCoachingActions() {
  return api.get<CoachingActionsApi>('/api/owner/coaching-actions');
}

export type UsageAllowanceApi = {
  used: number;
  limit: number | null;
  remaining: number | null;
};

export type CostTrendPointApi = {
  month: string;
  label: string;
  minutes: number;
  sessions: number;
  calls: number;
};

export type CostRepUsageApi = {
  id: string;
  name: string;
  sessions: number;
  minutes: number;
  learningMinutes: number;
  enrollments: number;
  modulesCompleted: number;
  quizAttempts: number;
  callAttempts: number;
};

export type CostCourseUsageApi = {
  id: string;
  title: string;
  status: string;
  modules: number;
  readyModules: number;
  enrollments: number;
  completions: number;
  completionPct: number | null;
  createdAt: string | null;
};

export type CostAnalysisApi = {
  branchId: string | null;
  branchName: string | null;
  planType: string;
  planLabel: string;
  subscriptionStatus: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  periodLabel: string;
  periodSource: string;
  assumedMonthlyCost: number | null;
  pricingConfigured: boolean;
  seats: {
    members: number;
    pendingInvites: number;
    used: number;
    limit: number;
    remaining: number;
    planLimit: number;
    workspaceCap: number | null;
  };
  minutes: UsageAllowanceApi;
  courses: UsageAllowanceApi;
  practiceMinutes: number;
  callMinutes: number;
  learningMinutes: number;
  voiceSessions: number;
  textSessions: number;
  avgSessionMinutes: number;
  publishedCourses: number;
  draftCourses: number;
  archivedCourses: number;
  modulesCreated: number;
  modulesReady: number;
  trainingSessions: number;
  activeLearners: number;
  enrollments: number;
  quizAttempts: number;
  callAttempts: number;
  funnel: { enrolled: number; inProgress: number; completed: number; graduated: number };
  trend: CostTrendPointApi[];
  repUsage: CostRepUsageApi[];
  courseUsage: CostCourseUsageApi[];
};

export async function fetchCostAnalysis() {
  return api.get<CostAnalysisApi>('/api/owner/cost-analysis');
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

export type OwnerStoreAssignment = {
  organization_id?: string;
  name?: string;
  dna_setup_mode: 'self' | 'invite' | 'later';
  manager_email?: string;
};

export type OwnerOnboardingCommit = {
  stores: Dealership[];
  self_unit_ids: string[];
  onboarding_completed: boolean;
};

export async function commitOwnerOnboarding(stores: OwnerStoreAssignment[]) {
  return api.post<OwnerOnboardingCommit>('/api/owner/onboarding/commit', { stores });
}

export async function assignStoreDna(body: OwnerStoreAssignment & { organization_id: string }) {
  return api.post<Dealership>('/api/owner/onboarding/assign-store', body);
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

// ─── Portfolio Overview ──────────────────────────────────────────────────────

export type StoreSnapshot = {
  dealership_id: string;
  dealership_name: string;
  brand: string;
  region: string;
  city?: string | null;
  store_type?: string | null;
  health_score: number;
  health_band: 'red' | 'yellow' | 'green' | string;
  trend_7d: number;
  flagged_reps: number;
  risk: string;
  module_completion_pct: number;
  manager_name?: string | null;
  dna_days_ago?: number | null;
  data_insufficient?: boolean;
  days_until_ready?: number | null;
  is_new?: boolean;
};

export type PortfolioRisk = {
  id: string;
  dealership_id: string;
  store_name: string;
  risk_type: string;
  priority_score: number;
  root_cause: string;
  primary_action: string;
  status: 'open' | 'resolved' | string;
  dismissed_at?: string | null;
  detected_at?: string | null;
  timeline_note?: string | null;
  resolution_note?: string | null;
  days_to_resolution?: number | null;
  signal_30d?: number[];
};

export type PortfolioTrendPoint = {
  date: string;
  readiness: number;
  readiness_min?: number | null;
  readiness_max?: number | null;
  turnover_rate: number;
};

export type PortfolioAnnotation = {
  date: string;
  label: string;
  kind: string;
  description?: string | null;
};

export type PortfolioInsight = {
  text: string;
};

export type PortfolioTrends = {
  range: '90d' | '6m' | '12m' | string;
  compare_yoy: boolean;
  series: PortfolioTrendPoint[];
  prior_year_series: PortfolioTrendPoint[];
  annotations: PortfolioAnnotation[];
  peer_turnover_benchmark?: number | null;
  insights?: PortfolioInsight[];
};

export type PortfolioOverview = {
  group_name: string;
  as_of: string;
  on_fire_count: number;
  watch_count: number;
  healthy_count: number;
  resolved_last_week: number;
  stores: StoreSnapshot[];
  risks: PortfolioRisk[];
  trends: PortfolioTrends;
  regions: string[];
  store_types: string[];
};

export type OverviewQuery = {
  includeResolved?: boolean;
  trendRange?: '90d' | '6m' | '12m';
  compareYoy?: boolean;
};

export async function fetchPortfolioOverview(q: OverviewQuery = {}) {
  const params = new URLSearchParams();
  if (q.includeResolved) params.set('include_resolved', 'true');
  if (q.trendRange) params.set('trend_range', q.trendRange);
  if (q.compareYoy) params.set('compare_yoy', 'true');
  const qs = params.toString();
  return api.get<PortfolioOverview>(`/api/owner/overview${qs ? `?${qs}` : ''}`);
}

export type StorePerson = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  training_status?: string | null;
};

export type StoreTrainee = {
  name: string;
  email?: string | null;
  status: string;
  modules_done: number;
  modules_total: number;
  progress_pct: number;
  days_in_ramp?: number | null;
};

export type StoreReport = {
  dealership_id: string;
  dealership_name: string;
  brand: string;
  region: string;
  city?: string | null;
  health_score: number;
  health_band: string;
  trend_7d: number;
  manager?: StorePerson | null;
  team: StorePerson[];
  headcount: number;
  admins_count: number;
  reps_count: number;
  new_hires_active: number;
  people_in_training: number;
  people_completed: number;
  module_completion_pct: number;
  avg_quiz_score?: number | null;
  avg_onboarding_days?: number | null;
  flagged_reps: number;
  lead_to_sale_pct?: number | null;
  csi_score?: number | null;
  dna_completion_pct?: number | null;
  dna_days_ago?: number | null;
  open_risks: PortfolioRisk[];
  trainees: StoreTrainee[];
  analysis: string[];
  as_of: string;
};

export async function fetchStoreReport(dealershipId: string) {
  return api.get<StoreReport>(`/api/owner/stores/${dealershipId}/report`);
}

export async function dismissPortfolioRisk(riskId: string) {
  return api.post<PortfolioRisk>('/api/owner/risks/dismiss', { risk_id: riskId });
}

export async function messageStoreManager(dealershipId: string, riskId?: string, note?: string) {
  return api.post<{ notified: number; manager_id: string }>('/api/owner/risks/message-manager', {
    dealership_id: dealershipId,
    risk_id: riskId,
    note,
  });
}
