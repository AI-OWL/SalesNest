/**
 * Hatch Admin API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api, authFetch } from '@/lib/api/authFetch';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeQueryString } from '@/lib/analytics/analyticsDateRange';
import type { PlaygroundConfirmedScenario } from '@/features/training/api/playgroundScenarioDraft';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
import type { ContentBlockType } from '@/store/hatchCourseStore';

// --- Types ---

export interface CompanyDna {
  id: string;
  organization_id: string;
  company_name: string;
  industry: string | null;
  company_size: string | null;
  company_one_pager: string | null;
  company_description: string | null;
  company_website: string | null;
  prospect_roles: string[] | null;
  icp_description: string | null;
  prospect_company_size_range: string | null;
  sales_methodology: string | null;
  ai_generated_objections: Array<{
    objection: string;
    category: string;
    severity: string;
    typical_role?: string;
  }> | null;
  ai_insights: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  /** True when the row is not saved yet and fields were inferred from org / onboarding. */
  is_prefilled?: boolean;
}

export interface CompanyDnaInput {
  company_name: string;
  industry?: string;
  company_size?: string;
  company_one_pager?: string;
  company_description?: string;
  company_website?: string;
  prospect_roles?: string[];
  icp_description?: string;
  prospect_company_size_range?: string;
  sales_methodology?: string;
}

export interface HatchConfig {
  id: string;
  organization_id: string;
  product_description: string | null;
  core_value_proposition: string | null;
  common_objections: string[] | null;
  common_buying_scenarios: string[] | null;
  training_duration: string | null;
  training_mix?: Record<string, unknown> | null;
  min_ai_calls: number | null;
  min_passing_score: number | null;
  must_complete_all_modules: boolean | null;
  can_skip_optional: boolean | null;
  can_retry_failed: boolean | null;
  curriculum_generated: boolean;
  setup_completed: boolean;
  setup_checklist_progress: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface HatchConfigInput {
  product_description?: string;
  core_value_proposition?: string;
  common_objections?: string[];
  common_buying_scenarios?: string[];
  training_duration?: 'fast_track' | 'standard' | 'deep_ramp';
  training_mix?: Record<string, unknown>;
  must_complete_all_modules?: boolean;
  can_skip_optional?: boolean;
  can_retry_failed?: boolean;
}

export interface ChecklistItemData {
  key: string;
  label: string;
  completed: boolean;
  order: number;
  route: string;
}

export interface ChecklistData {
  items: ChecklistItemData[];
  completed_count: number;
  total_count: number;
  all_completed: boolean;
}

export interface DashboardData {
  checklist: ChecklistData;
  organization_name: string;
  has_company_dna: boolean;
  has_hatch_config: boolean;
  invited_count: number;
  setup_completed: boolean;
}

export interface TeamStats {
  total_enrolled: number;
  in_progress: number;
  completed: number;
  graduated: number;
  avg_progress_percent: number;
}

export interface CourseSummary {
  id: string | null;
  title: string | null;
  status: string | null;
  module_count: number;
  has_content: boolean;
}

export interface EnhancedDashboardData extends DashboardData {
  team_stats: TeamStats;
  course_summary: CourseSummary;
  dna_overall_pct?: number;
  dna_industry?: string | null;
  new_hire_module_target?: number;
  new_hire_course_title?: string | null;
}

export interface ContentBlockPreview {
  id: string;
  block_type: ContentBlockType;
  order_index: number;
  title: string | null;
  content: Record<string, unknown> | null;
}

export interface ModulePreview {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, unknown> | null;
  assessment_quiz_config: Record<string, unknown> | null;
  content_blocks: ContentBlockPreview[];
}

export interface CoursePreview {
  id: string;
  title: string;
  description: string | null;
  status: string;
  version: string;
  is_active: boolean;
  module_count: number;
  modules: ModulePreview[];
  created_at: string;
  updated_at: string;
}

export interface GenerateInsightsResult {
  ai_generated_objections: Array<{
    objection: string;
    category: string;
    severity: string;
    typical_role?: string;
  }>;
  ai_insights: Record<string, unknown>;
}

// --- API Functions ---

export async function getCompanyDna() {
  return api.get<CompanyDna>('/api/hatch/admin/company-dna');
}

export async function saveCompanyDna(data: CompanyDnaInput) {
  return api.post<CompanyDna>('/api/hatch/admin/company-dna', data);
}

export async function generateInsights() {
  return api.post<GenerateInsightsResult>(
    '/api/hatch/admin/company-dna/generate-insights'
  );
}

export interface UploadDocumentResult {
  extracted_text: string;
}

/** Upload a company document (PDF or DOCX); returns extracted text for Company Information. */
export async function uploadCompanyDocument(
  file: File
): Promise<{ data: UploadDocumentResult | null; error: string | null }> {
  const formData = new FormData();
  formData.append('file', file);
  const endpoint = `${API_URL}/api/hatch/admin/company-dna/upload-document`;
  const result = await authFetch<UploadDocumentResult>(endpoint, {
    method: 'POST',
    body: formData,
  });
  return { data: result.data, error: result.error };
}

export async function getHatchConfig() {
  return api.get<HatchConfig>('/api/hatch/admin/config');
}

export async function saveHatchConfig(data: HatchConfigInput) {
  return api.post<HatchConfig>('/api/hatch/admin/config', data);
}

/** Same resource as getHatchConfig; matches Product & messaging in admin. */
export async function getProductContext() {
  return getHatchConfig();
}

export async function saveProductContext(data: HatchConfigInput) {
  return saveHatchConfig(data);
}

// --- DNA deep enrichment status (org settings) ---

export type DnaEnrichmentStatus = {
  organization_id: string;
  status: 'not_started' | 'pending' | 'complete' | 'failed';
  updated_at?: string | null;
  error?: string | null;
};

export async function getDnaEnrichmentStatus(organizationId: string) {
  return api.get<DnaEnrichmentStatus>(
    `/api/hatch/admin/dna-enrichment-status/${organizationId}`
  );
}

export async function getChecklist() {
  return api.get<ChecklistData>('/api/hatch/admin/checklist');
}

/** CRM deal enrichment job (org settings) — on-demand from admin. */
export type CrmEnrichmentStatusApi = {
  status: 'not_started' | 'pending' | 'complete' | 'failed';
  timeline_days: number;
  deals_analyzed: number;
  objections_found: number;
  win_rate: number;
  updated_at: string;
  error: string | null;
};

export async function getCrmEnrichmentStatus() {
  return api.get<CrmEnrichmentStatusApi>('/api/hatch/admin/crm-enrichment/status');
}

export async function startCrmEnrichment(timelineDays: 30 | 60 | 90 | 180) {
  return api.post<{ status: 'started'; timeline_days: number }>(
    '/api/hatch/admin/crm-enrichment/start',
    { timeline_days: timelineDays }
  );
}

export async function triggerCurriculumGeneration() {
  return api.post<{ success: boolean; message: string }>(
    '/api/hatch/admin/generate-curriculum'
  );
}

export async function getDashboard() {
  return api.get<DashboardData>('/api/hatch/admin/dashboard');
}

export async function getEnhancedDashboard() {
  return api.get<EnhancedDashboardData>('/api/hatch/admin/dashboard/enhanced', {
    timeoutMs: 45_000,
  });
}

export async function getCoursePreview() {
  return api.get<CoursePreview>('/api/hatch/admin/course-preview');
}

// --- AI Company Analyzer (re-exports) ---

export {
  analyzeCompany,
  extractDocument,
  type AnalyzeCompanyInput,
  type AnalyzeCompanyResult,
  type ExtractDocumentResult,
} from './companyAnalyzer';

// --- Dev Tools ---

export async function devSelfEnroll(courseId?: string) {
  const query = courseId ? `?course_id=${courseId}` : '';
  return api.post<{
    success: boolean;
    message: string;
    enrollment_id: string;
    course_id: string;
    course_title: string;
  }>(`/api/hatch/admin/dev/self-enroll${query}`);
}

export type HatchCourseEnrollPersonResult = {
  profile_id: string;
  outcome: 'enrolled' | 'reactivated' | 'already_active' | 'already_completed' | 'invalid_profile';
  enrollment_id?: string | null;
  detail?: string | null;
};

export type HatchCourseEnrollResponse = {
  course_id: string;
  course_title: string;
  results: HatchCourseEnrollPersonResult[];
};

/** Admin: enroll org profiles in a specific Hatch course (`hatch_enrollments` keyed by profile + course). */
export async function postHatchCourseEnroll(courseId: string, profileIds: string[]) {
  return api.post<HatchCourseEnrollResponse>(`/api/hatch/admin/courses/${encodeURIComponent(courseId)}/enroll`, {
    profile_ids: profileIds,
  });
}

export async function devResetFull(includeCompanyDna: boolean = false) {
  return api.post<{ success: boolean; message: string }>(
    `/api/hatch/admin/dev/reset-full?include_company_dna=${includeCompanyDna}`
  );
}

export async function devResetCurriculum() {
  return api.post<{ success: boolean; message: string }>(
    '/api/hatch/admin/dev/reset-curriculum'
  );
}

/** Returned when POST is synchronous (no SQS queue URL configured). */
export interface DnaModuleGenerationSyncPayload {
  course_id: string;
  modules: unknown[];
  count: number;
}

/** Returned when `DNA_MODULE_GENERATION_SQS_QUEUE_URL` is set (HTTP 202). */
export interface DnaModuleGenerationQueuedPayload {
  queued: boolean;
  job_id: string;
  status_url: string;
  message?: string;
}

/** Response from GET .../jobs/{job_id}. */
export interface DnaModuleGenerationJobStatus {
  job_id: string;
  status: string;
  course_id?: string | null;
  modules_count?: number | null;
  error?: string | null;
}

export async function generateCourseModulesFromDna() {
  return api.post<DnaModuleGenerationSyncPayload | DnaModuleGenerationQueuedPayload>(
    '/api/hatch/admin/course/generate-modules'
  );
}

export async function fetchDnaModuleGenerationJobStatus(jobId: string) {
  return api.get<DnaModuleGenerationJobStatus>(
    `/api/hatch/admin/course/generate-modules/jobs/${jobId}`
  );
}

export interface HatchRepProgressRow {
  user_id: string;
  course_id?: string | null;
  full_name: string | null;
  email: string | null;
  enrollment_status: string;
  enrolled_at: string;
  /** Set when enrollment_status is graduated — Team provenance only. */
  graduated_at?: string | null;
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
  avg_score?: number;
  last_active_at?: string | null;
  /** Modules with end-of-module voice enabled where the rep has not passed the drill yet */
  voice_practice_pending?: number;
}

export interface HatchRepModuleProgressRow {
  module_id: string;
  module_title: string;
  order_index: number;
  status: string;
  blocks_completed: number;
  blocks_total: number;
  milestone_call_passed?: boolean | null;
  milestone_call_score?: number | null;
  assessment_quiz_passed?: boolean | null;
  assessment_quiz_score?: number | null;
  assessment_quiz_attempts?: number;
  time_spent_seconds: number;
  started_at?: string | null;
  completed_at?: string | null;
  end_of_module_voice_enabled?: boolean;
  voice_practice_passed?: boolean | null;
  voice_practice_attempts?: number;
  voice_practice_last_score?: number | null;
}

export interface HatchRepDetailedProgressPayload {
  user_id: string;
  full_name: string | null;
  email: string | null;
  enrollment_id: string;
  enrollment_status: string;
  enrolled_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  graduated_at?: string | null;
  modules: HatchRepModuleProgressRow[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
  total_time_spent_seconds: number;
}

export type HatchTeamHeatmapCell = {
  module_id: string;
  module_title: string;
  user_id: string;
  rep_name: string;
  score: number | null;
  status: string;
  format?: 'live_sim' | 'async' | 'quiz' | 'milestone';
  workspace_health_status?: 'on_track' | 'at_risk' | 'behind' | null;
  end_of_module_voice_enabled?: boolean;
  voice_practice_passed?: boolean | null;
  voice_practice_attempts?: number;
  voice_practice_last_score?: number | null;
  course_id?: string | null;
  course_title?: string | null;
  order_index?: number | null;
};

export type ModuleAnalyticsPayload = {
  module_id: string;
  module_title: string;
  module_code: string;
  order_index: number;
  format: 'live_sim' | 'async' | 'quiz' | 'milestone';
  course_title: string;
  target_date: string;
  rep_count: number;
  passed_count: number;
  in_progress_count: number;
  not_started_count: number;
  pass_rate: number;
  completion_pct: number;
  avg_score: number | null;
  health_status: 'on_track' | 'at_risk' | 'behind';
  health_status_source: 'derived' | 'manual';
  score_trend: { date: string; avg_score: number; completions: number }[];
  activity: { id: string; category: string; body: string; occurred_at: string }[];
  coaching_focus: { text: string }[];
  range_days: number;
};

export async function fetchModuleAnalytics(moduleId: string, rangeDays = 30) {
  return api.get<ModuleAnalyticsPayload>(
    `/api/hatch/admin/analytics/module/${encodeURIComponent(moduleId)}?range_days=${rangeDays}`,
  );
}

export async function patchModuleHealth(
  moduleId: string,
  healthStatus: 'on_track' | 'at_risk' | 'behind',
) {
  return api.patch<{ ok: boolean; health_status: string; health_status_source: string }>(
    `/api/hatch/admin/analytics/module/${encodeURIComponent(moduleId)}/health`,
    { health_status: healthStatus },
  );
}

export type VoiceDeliveryParam = {
  key: string;
  label: string;
  category: string;
  track: 'skill' | 'style' | string;
  captures: string;
  value: number | null;
  value_kind: 'score' | 'rate' | 'count' | 'wpm' | 'seconds' | string;
  sample_count: number;
  threshold: number | null;
  status: 'good' | 'watch' | 'flag' | string | null;
};

export type VoiceDeliveryCategory = {
  id: string;
  title: string;
  params: VoiceDeliveryParam[];
};

export type VoiceDeliveryRepSlice = {
  user_id: string;
  full_name: string | null;
  skill_score: number | null;
  skills: VoiceDeliveryParam[];
  styles: VoiceDeliveryParam[];
  audio_scores: Record<string, number>;
  categories: VoiceDeliveryCategory[];
};

export type VoiceDeliveryAnalyticsPayload = {
  sessions_with_audio: number;
  scored_sessions: number;
  skill_score: number | null;
  skill_event_counts: Record<string, number>;
  thresholds: Record<string, number>;
  categories: VoiceDeliveryCategory[];
  per_rep: VoiceDeliveryRepSlice[];
};

export type VoiceLiveAnalyticsPayload = {
  practice_sessions: number;
  completed_sessions: number;
  in_progress_sessions: number;
  abandoned_sessions: number;
  dropped_sessions: number;
  dropped_rate_pct: number | null;
  voice_sessions: number;
  text_sessions: number;
  scored_sessions: number;
  avg_session_score: number | null;
  avg_duration_seconds: number | null;
  needs_coaching_reps: number;
  weakest_skill: string | null;
  weakest_skill_score: number | null;
  score_bands: { label: string; count: number }[];
  skill_gaps: { label: string; avg_score: number | null; sample_count: number }[];
  focus_themes: { label: string; count: number }[];
  volume_over_time: { date: string; sessions: number; avg_score: number | null }[];
  score_trend_over_time?: { date: string; sessions: number; avg_score: number | null }[];
  per_rep: {
    user_id: string;
    full_name: string | null;
    session_count: number;
    completed_sessions: number;
    in_progress_sessions: number;
    abandoned_sessions: number;
    dropped_sessions: number;
    dropped_rate_pct: number | null;
    scored_sessions: number;
    voice_sessions: number;
    text_sessions: number;
    avg_score: number | null;
    weakest_skill: string | null;
    weakest_score: number | null;
    score_bands: { label: string; count: number }[];
    skill_gaps: { label: string; avg_score: number | null; sample_count: number }[];
    focus_themes: { label: string; count: number }[];
    volume_over_time: { date: string; sessions: number; avg_score: number | null }[];
  }[];
  assigned_scenarios: {
    scenario_id: string;
    scenario_title: string;
    user_id: string;
    full_name: string | null;
    session_count: number;
    completed_sessions: number;
    abandoned_sessions: number;
    best_score: number | null;
    avg_score: number | null;
    last_practiced_at: string | null;
    status: 'not_started' | 'in_progress' | 'completed';
  }[];
  coaching_command?: {
    filter_tiles: {
      id: string;
      label: string;
      count: number;
      hint: string;
      people: string[];
    }[];
    priority_queue: {
      user_id: string;
      full_name: string | null;
      urgency: 'red' | 'amber' | 'neutral' | string;
      why: string;
      suggested_action: string;
      avg_score: number | null;
      weakest_skill: string | null;
      weakest_score: number | null;
      days_since_last_scored: number | null;
      last_scored_at: string | null;
      filter_tags: string[];
      severity: number;
      moments: {
        user_id: string;
        full_name: string | null;
        label: string;
        moment_type: string;
        quote: string | null;
        coaching_note: string | null;
        timestamp_seconds: number | null;
        session_id: string | null;
        practiced_at: string | null;
      }[];
    }[];
    effectiveness: {
      user_id: string;
      full_name: string | null;
      skill_label: string | null;
      before_score: number | null;
      after_score: number | null;
      delta: number | null;
      touchpoint_at: string | null;
      improved: boolean;
      stalled: boolean;
      detail: string;
    }[];
    skill_command: {
      label: string;
      avg_score: number | null;
      sample_count: number;
      session_count: number;
      scored_rep_count: number;
      weak_rep_count: number;
      trajectory: 'improving' | 'declining' | 'flat' | 'unknown' | string;
      score_delta: number | null;
      trend: { period: string; avg_score: number | null; sample_count: number }[];
      recommended_action: string | null;
      training_completion_pct: number | null;
      training_completion_label: string | null;
      reps: {
        user_id: string;
        full_name: string | null;
        score: number | null;
        sample_count: number;
        last_practiced_at: string | null;
      }[];
    }[];
  } | null;
  recent_conversations?: {
    session_id: string;
    rep_name?: string | null;
    title?: string | null;
    prospect_name?: string | null;
    practiced_at?: string | null;
    score?: number | null;
    why?: string | null;
    improve?: string | null;
  }[];
  voice_delivery?: VoiceDeliveryAnalyticsPayload | null;
  range_days: number;
  summary?: {
    practice_sessions: number;
    completed_sessions: number;
    in_progress_sessions: number;
    abandoned_sessions: number;
    dropped_sessions: number;
    dropped_rate_pct: number | null;
    scored_sessions: number;
    voice_sessions: number;
    text_sessions: number;
    completion_pct: number | null;
    scored_pct: number | null;
    avg_score: number | null;
    avg_duration_seconds: number | null;
    needs_coaching_reps: number;
    weakest_skill: string | null;
    weakest_skill_score: number | null;
    active_reps: number;
  };
  section_insight?: AdminSectionInsightPayload;
};

export type AdminSectionInsightPayload = {
  tone: string;
  headline: string;
  summary: string;
  highlights: { label: string; value: string; tone?: string | null }[];
  actions: string[];
};

export async function fetchVoiceLiveAnalytics(
  range: AnalyticsDateRange,
  teamId?: string,
) {
  const base = withAnalyticsRange('/api/hatch/admin/analytics/voice-live', range);
  if (teamId && teamId !== 'all') {
    const sep = base.includes('?') ? '&' : '?';
    return api.get<VoiceLiveAnalyticsPayload>(
      `${base}${sep}team_id=${encodeURIComponent(teamId)}`,
    );
  }
  return api.get<VoiceLiveAnalyticsPayload>(base);
}

export type CrmIntegrationsAnalyticsPayload = {
  connected_crms: number;
  connected_workspaces: number;
  deals_in_dna: number;
  objections_in_dna: number;
  sync_errors: number;
  sync_success_rate: number | null;
  sync_failure_rate?: number | null;
  workspace_sync_runs: number;
  workspace_events_ingested: number;
  sync_runs_per_day: {
    date: string;
    runs: number;
    failures: number;
    events_ingested: number;
    failure_rate_pct?: number | null;
    success_rate_pct?: number | null;
  }[];
  connections: {
    kind: string;
    provider: string;
    status: string;
    last_sync_at: string | null;
    last_sync_status: string | null;
    last_sync_error: string | null;
    last_sync_deals_count: number | null;
    last_sync_objections_count: number | null;
  }[];
  sync_history?: {
    occurred_at: string;
    provider: string;
    kind: string;
    status: string;
    deals_pulled: number | null;
    objections_extracted: number | null;
    events_ingested: number | null;
    duration_seconds: number | null;
  }[];
  range_days: number;
  sync_summary?: {
    connected_crms: number;
    connected_workspaces: number;
    deals_in_dna: number;
    objections_in_dna: number;
    sync_errors: number;
    sync_success_rate: number | null;
    workspace_sync_runs: number;
    workspace_events_ingested: number;
    total_connections: number;
    healthy_connections: number;
    problem_connections: number;
  };
  connection_health?: {
    health: string;
    label: string;
    count: number;
    connections: { key: string; kind: string; provider: string; status: string; detail: string }[];
  }[];
  field_intelligence?: {
    objections: {
      text: string;
      frequency_label: string;
      rank: number;
      scenario_exists: boolean;
      scenario_title: string | null;
      team_avg_score: number | null;
      gap_action: string;
    }[];
    objections_source: string;
    lost_stages: { stage: string; count: number | null; rank: number }[];
    stages_have_counts: boolean;
    knowledge: {
      category: string;
      label: string;
      event_count: number;
      last_ingested_at: string | null;
    }[];
    dna_flow: {
      id: string;
      label: string;
      count: number;
      populated: boolean;
      detail: string;
    }[];
    deals_analyzed?: number | null;
  } | null;
  section_insight?: AdminSectionInsightPayload;
};

export async function fetchCrmIntegrationsAnalytics(range: AnalyticsDateRange) {
  return api.get<CrmIntegrationsAnalyticsPayload>(
    withAnalyticsRange('/api/hatch/admin/analytics/crm-integrations', range),
  );
}

export async function fetchAdminSectionInsights(
  section: string,
  range: AnalyticsDateRange,
  opts?: { teamId?: string; courseId?: string },
) {
  const qs = analyticsRangeQueryString(range);
  const params = new URLSearchParams(qs);
  params.set('section', section);
  if (opts?.teamId && opts.teamId !== 'all') params.set('team_id', opts.teamId);
  if (opts?.courseId) params.set('course_id', opts.courseId);
  return api.get<AdminSectionInsightPayload>(
    `/api/hatch/admin/analytics/section-insights?${params.toString()}`,
  );
}

export async function fetchManagerBrief(
  range: AnalyticsDateRange,
  teamId?: string,
) {
  const qs = analyticsRangeQueryString(range);
  const params = new URLSearchParams(qs);
  if (teamId && teamId !== 'all') params.set('team_id', teamId);
  return api.get<Record<string, unknown>>(
    `/api/hatch/admin/analytics/manager-brief?${params.toString()}`,
  );
}

export type CoursesSectionPayload = {
  courses: { id: string; title: string; lesson_count: number }[];
  summary: Record<string, unknown>;
  lessons: Record<string, unknown>[];
  rep_rows: Record<string, unknown>[];
  section_insight: AdminSectionInsightPayload;
  range_days: number;
  dropoff_by_module?: {
    module_id: string;
    title: string;
    order: number;
    started: number;
    passed: number;
    dropoff_pct: number | null;
  }[];
  time_outliers?: {
    module_id: string;
    title: string;
    avg_minutes: number;
    expected_minutes: number;
    ratio: number;
  }[];
};

export async function fetchCoursesSection(
  range: AnalyticsDateRange,
  opts?: { courseId?: string; teamId?: string },
) {
  const qs = analyticsRangeQueryString(range);
  const params = new URLSearchParams(qs);
  if (opts?.courseId && opts.courseId !== 'all') params.set('course_id', opts.courseId);
  if (opts?.teamId && opts.teamId !== 'all') params.set('team_id', opts.teamId);
  return api.get<CoursesSectionPayload>(
    `/api/hatch/admin/analytics/courses-section?${params.toString()}`,
  );
}

// --- Team Results (Phase 1) ---

export type TeamResultsTrendPoint = {
  date: string;
  avg_score: number | null;
  call_count: number;
};

export type TeamResultsTrendPayload = {
  current_avg_score: number | null;
  prior_avg_score: number | null;
  delta: number | null;
  current_call_volume: number;
  prior_call_volume: number;
  has_prior_data: boolean;
  series: TeamResultsTrendPoint[];
};

export type TeamResultsPersonRow = {
  user_id: string;
  full_name: string;
  avg_score: number | null;
  score_delta: number | null;
  practice_call_count: number;
  last_practice_at: string | null;
  course_progress_percent: number;
  readiness_label: string;
  readiness_detail: string | null;
  weakest_skill: string | null;
  weakest_skill_score: number | null;
  real_call_count: number;
};

export type TeamResultsSkillCell = {
  avg_score: number | null;
  session_count: number;
};

export type TeamResultsSkillRow = {
  user_id: string;
  full_name: string;
  overall: TeamResultsSkillCell;
  objection_handling: TeamResultsSkillCell;
  tonality: TeamResultsSkillCell;
  pacing: TeamResultsSkillCell;
};

export type TeamResultsSkillsPayload = {
  rows: TeamResultsSkillRow[];
  team_average: TeamResultsSkillRow | null;
};

export type TeamResultsPayload = {
  trend: TeamResultsTrendPayload;
  people: TeamResultsPersonRow[];
  skills: TeamResultsSkillsPayload;
  range_days: number;
};

export async function fetchTeamResults(
  range: AnalyticsDateRange,
  teamId?: string,
) {
  const base = withAnalyticsRange('/api/hatch/admin/analytics/team-results', range);
  if (teamId && teamId !== 'all') {
    const sep = base.includes('?') ? '&' : '?';
    return api.get<TeamResultsPayload>(
      `${base}${sep}team_id=${encodeURIComponent(teamId)}`,
    );
  }
  return api.get<TeamResultsPayload>(base);
}

export type OnboardingJourneyStep = {
  id: string;
  label: string;
  status: 'completed' | 'current' | 'in_progress' | 'pending' | string;
  completed_at: string | null;
  detail: string | null;
};

export type OnboardingJourneyPayload = {
  steps: OnboardingJourneyStep[];
  current_step_id: string | null;
  complete?: boolean;
  started_at?: string | null;
  ready_at?: string | null;
  duration_days?: number | null;
  dna_source?: string | null;
};

export type OnboardingTeamSetupPayload = {
  invites_sent: number;
  invites_accepted: number;
  enrolled_count: number;
  active_count: number;
  reps_started: number;
  reps_completed_module: number;
  course_status: 'none' | 'draft' | 'published' | string | null;
  course_title: string | null;
  connected_crms: number;
  crm_providers: string[];
  connected_workspaces: number;
  workspace_providers: string[];
  domain_verified: boolean | null;
};

export type DnaQualityAreaRow = {
  key: string;
  label: string;
  completeness_pct: number;
  quality_pct: number;
  quality_label: 'Detailed' | 'Basic' | 'Thin' | string;
  detail: string;
  metrics?: Record<string, unknown>;
};

export type DnaFixNextItem = {
  area: string;
  kind: string;
  priority: number;
  title: string;
  detail: string;
};

export type DnaQualityPayload = {
  areas: DnaQualityAreaRow[];
  fix_next: DnaFixNextItem[];
};

export type DnaCoverageAreaRow = {
  key: string;
  label: string;
  dna_items: number;
  courses: number;
  scenarios: number;
  voice_prompts: number;
  unused_items: number | null;
};

export type DnaCoveragePayload = {
  areas: DnaCoverageAreaRow[];
  highlights: string[];
  field_level_provenance: boolean;
  notes: string;
};

export type DnaFreshnessAreaRow = {
  key: string;
  label: string;
  last_updated_at: string | null;
  days_since_update: number | null;
  source: string;
  stale_status: 'fresh' | 'may_be_outdated' | 'likely_stale' | 'unknown' | string;
};

export type DnaFreshnessPayload = {
  areas: DnaFreshnessAreaRow[];
  overall_updated_at: string | null;
  dna_built_at: string | null;
  crm_enrichment_at: string | null;
  latest_source_file_at: string | null;
  field_level_tracking: boolean;
  notes: string;
};

export type DnaPerformanceAreaRow = {
  key: string;
  label: string;
  dna_score: number;
  quality_pct: number;
  completeness_pct: number;
  team_avg_score: number | null;
  session_count: number;
  status: string;
  status_label: string;
};

export type DnaPerformancePayload = {
  areas: DnaPerformanceAreaRow[];
  mismatches: string[];
  notes: string;
};

export type OnboardingSectionPayload = {
  gaps: Record<string, unknown> | null;
  readiness: Record<string, unknown> | null;
  summary: Record<string, unknown>;
  areas: Record<string, unknown>[];
  gap_rows: Record<string, unknown>[];
  section_insight: AdminSectionInsightPayload;
  dna_health_distribution?: { label: string; count: number }[];
  peer_org_dna_distribution?: { label: string; count: number }[];
  onboarding_timing?: {
    current_org_days: number | null;
    current_org_completed: boolean;
    current_org_status: string;
    median_days: number | null;
    sample_size: number;
    distribution: { label: string; count: number }[];
    scope: string;
  } | null;
  journey?: OnboardingJourneyPayload | null;
  team_setup?: OnboardingTeamSetupPayload | null;
  dna_quality?: DnaQualityPayload | null;
  dna_coverage?: DnaCoveragePayload | null;
  dna_freshness?: DnaFreshnessPayload | null;
  dna_performance?: DnaPerformancePayload | null;
};

export async function fetchOnboardingSection() {
  return api.get<OnboardingSectionPayload>('/api/hatch/admin/analytics/onboarding-section');
}

export async function fetchRagJobsSummary() {
  return api.get<{ rag_jobs_this_month: number }>('/api/hatch/admin/analytics/rag-jobs');
}

export type HatchAnalyticsLeaderboardRow = {
  user_id: string;
  name: string;
  rank: number;
  modules_completed: number;
  quiz_avg_score: number;
  hatch_xp: number;
  blocks_completed: number;
  streak: number;
  total_modules: number;
  days_since_enrollment: number;
};

export async function fetchHatchAnalyticsLeaderboard(courseId?: string) {
  const q = courseId && courseId !== 'all' ? `?course_id=${encodeURIComponent(courseId)}` : '';
  return api.get<HatchAnalyticsLeaderboardRow[]>(`/api/hatch/admin/analytics/hatch-leaderboard${q}`);
}

export type ModuleTimeSpentPayload = {
  modules: {
    module_id: string;
    module_title: string;
    order_index: number;
    course_id: string | null;
    avg_seconds: number;
    longer_than_usual: boolean;
  }[];
  org_avg_seconds: number | null;
};

export async function fetchModuleTimeSpent(courseId?: string) {
  const q = courseId && courseId !== 'all' ? `?course_id=${encodeURIComponent(courseId)}` : '';
  return api.get<ModuleTimeSpentPayload>(`/api/hatch/admin/analytics/module-time${q}`);
}

export type ModuleAttemptsToPassPayload = {
  modules: {
    module_id: string;
    module_title: string;
    order_index: number;
    course_id: string | null;
    avg_attempts: number;
    reps_who_passed: number;
  }[];
};

export async function fetchModuleAttemptsToPass(courseId?: string) {
  const q = courseId && courseId !== 'all' ? `?course_id=${encodeURIComponent(courseId)}` : '';
  return api.get<ModuleAttemptsToPassPayload>(
    `/api/hatch/admin/analytics/module-attempts-to-pass${q}`,
  );
}

export async function fetchHatchAdminProgress() {
  return api.get<{
    reps: HatchRepProgressRow[];
    total_enrolled: number;
    total_completed: number;
    total_graduated: number;
  }>('/api/hatch/admin/progress');
}

export async function fetchRepDetailedProgress(userId: string) {
  return api.get<HatchRepDetailedProgressPayload>(`/api/hatch/admin/progress/${userId}`);
}

function withAnalyticsRange(path: string, range: AnalyticsDateRange): string {
  const qs = analyticsRangeQueryString(range);
  return `${path}?${qs}`;
}

export async function fetchTeamAnalytics(range: AnalyticsDateRange) {
  return api.get<{
    completion_over_time: {
      date: string;
      completion_pct: number;
      new_completions?: number;
    }[];
    score_distribution: { label: string; count: number }[];
    heatmap: HatchTeamHeatmapCell[];
    modules_published: number;
    workspace_kpis?: {
      enrolled: number;
      enrolled_delta: number | null;
      avg_completion: number;
      avg_completion_delta: number | null;
      sessions: number;
      sessions_delta: number | null;
      graduated: number;
      graduated_delta: number | null;
    } | null;
    range_days?: number;
    start_date?: string | null;
    end_date?: string | null;
  }>(withAnalyticsRange('/api/hatch/admin/analytics/team', range));
}

export type AnalyticsOverviewPayload = {
  reps: HatchRepProgressRow[];
  total_enrolled: number;
  total_completed: number;
  total_graduated: number;
  completion_over_time: {
    date: string;
    completion_pct: number;
    new_completions?: number;
  }[];
  score_distribution: { label: string; count: number }[];
  heatmap: HatchTeamHeatmapCell[];
  modules_published: number;
  workspace_kpis?: {
    enrolled: number;
    enrolled_delta: number | null;
    avg_completion: number;
    avg_completion_delta: number | null;
    sessions: number;
    sessions_delta: number | null;
    graduated: number;
    graduated_delta: number | null;
  } | null;
  range_days: number;
  start_date?: string | null;
  end_date?: string | null;
};

export type MemberVoiceSessionRow = {
  session_id: string;
  title: string;
  persona_name?: string | null;
  started_at?: string | null;
  duration_seconds: number;
  status: string;
  overall_score?: number | null;
  grade?: string | null;
  headline?: string | null;
  summary?: string | null;
  tonality?: number | null;
  pacing?: number | null;
  objection_handling?: number | null;
  talk_listen?: number | null;
  strengths: string[];
  improvements: string[];
};

export type MemberAnalyticsSlicePayload = {
  detail: HatchRepDetailedProgressPayload | null;
  sessions: RepSkillSessionRow[];
  voice_sessions?: MemberVoiceSessionRow[];
  range_days: number;
  start_date?: string | null;
  end_date?: string | null;
};

export type AnalyticsSearchableMemberRow = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  progress_percent: number;
};

export async function fetchAnalyticsSearchableMembers() {
  return api.get<{ members: AnalyticsSearchableMemberRow[] }>(
    '/api/hatch/admin/analytics/members',
  );
}

export async function fetchAnalyticsOverview(range: AnalyticsDateRange) {
  return api.get<AnalyticsOverviewPayload>(
    withAnalyticsRange('/api/hatch/admin/analytics/overview', range),
  );
}

export async function fetchMemberAnalyticsSlice(userId: string, range: AnalyticsDateRange) {
  return api.get<MemberAnalyticsSlicePayload>(
    withAnalyticsRange(`/api/hatch/admin/analytics/member/${encodeURIComponent(userId)}`, range),
  );
}

export type AdminCohortTeam = {
  id: string;
  name: string;
  color: string;
  rep_count: number;
};

export async function fetchAdminCohorts() {
  return api.get<{ teams: AdminCohortTeam[] }>('/api/hatch/admin/cohorts');
}

export type RepSkillSessionRow = { name: string; date: string; score: number };
export type RepCourseRecRow = { title: string; reason: string; course_id: string };

export async function fetchRepSkillAnalytics(userId: string, range: AnalyticsDateRange) {
  return api.get<{
    sessions: RepSkillSessionRow[];
    deltas: Record<string, number>;
    trend: number;
    course_recs: RepCourseRecRow[];
  }>(withAnalyticsRange(`/api/hatch/admin/reps/${encodeURIComponent(userId)}/skill-analytics`, range));
}

export async function fetchRepFlags() {
  return api.get<{ flagged_rep_ids: string[] }>('/api/hatch/admin/rep-flags');
}

export async function postRepFlag(repId: string, reason = 'coaching') {
  return api.post<{ ok: boolean }>('/api/hatch/admin/rep-flags', { rep_id: repId, reason });
}

export async function postHatchEnrichCompany(body: { company_name: string; website?: string }) {
  return api.post<{
    description: string;
    value_props: string;
    recent_news: { title: string; url: string; summary: string }[];
    risk_signals: string[];
  }>('/api/hatch/ai/enrich-company', body);
}

export async function postHatchImproveText(body: { text: string; context?: string }) {
  return api.post<{ improved: string }>('/api/hatch/ai/improve-text', body);
}

export async function postHatchOwnerInsights() {
  return api.post<{
    insights: {
      type: string;
      headline: string;
      explanation: string;
      suggested_action?: string | null;
    }[];
  }>('/api/hatch/ai/insights', {});
}

export async function postHatchRepAnalysis(userId: string) {
  return api.post<{
    strengths: string[];
    growth_areas: string[];
    recommendations: string[];
  }>('/api/hatch/ai/rep-analysis', { user_id: userId });
}

export type AdminAssignedScenarioAssignee = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  completed?: boolean;
  best_score?: number | null;
};

export type AdminAssignedScenarioRow = {
  id: string;
  title: string;
  description: string | null;
  difficulty: string;
  persona_name: string;
  is_active: boolean;
  created_at: string;
  assignees: AdminAssignedScenarioAssignee[];
  persona_disc_type?: string | null;
  persona_industry?: string | null;
  persona_tone?: string | null;
  persona_gender?: string | null;
  background?: string | null;
  objection_patterns?: string[];
  opening_line?: string | null;
  situation_brief?: string | null;
  practice_prompt?: string | null;
  user_notes?: string | null;
  generated_from?: string | null;
  overdue?: boolean;
  call_type?: string | null;
  source_scenario_id?: string | null;
};

export async function fetchAdminTrainingScenarios() {
  return api.get<{ scenarios: AdminAssignedScenarioRow[] }>('/api/hatch/admin/training-scenarios');
}

export async function fetchAdminTrainingScenarioStarters() {
  return api.get<{ starters: string[] }>('/api/hatch/admin/training-scenarios/starters');
}

export type ScenarioPracticeMember = {
  user_id: string;
  completed: boolean;
  best_score: number | null;
};

export async function fetchAdminTrainingScenarioPracticeStatus(scenarioId: string, callType?: string) {
  const qs = new URLSearchParams({ scenario_id: scenarioId });
  if (callType) qs.set('call_type', callType);
  return api.get<{
    scenario_id: string;
    assigned_user_ids: string[];
    members: ScenarioPracticeMember[];
  }>(`/api/hatch/admin/training-scenarios/practice-status?${qs.toString()}`);
}

export async function fetchAdminTrainingScenario(scenarioId: string) {
  return api.get<{ scenario: AdminAssignedScenarioRow }>(
    `/api/hatch/admin/training-scenarios/${encodeURIComponent(scenarioId)}`,
  );
}

export async function postAdminTrainingScenario(body: {
  confirmed_scenario: PlaygroundConfirmedScenario;
  assignee_ids: string[];
  call_type?: string;
}) {
  return api.post<{ scenario: AdminAssignedScenarioRow }>('/api/hatch/admin/training-scenarios', body);
}

export async function patchAdminTrainingScenarioAssignees(scenarioId: string, assigneeIds: string[], callType?: string) {
  return api.patch<{ scenario: AdminAssignedScenarioRow }>(
    `/api/hatch/admin/training-scenarios/${encodeURIComponent(scenarioId)}/assignees`,
    { assignee_ids: assigneeIds, call_type: callType },
  );
}

export async function deleteAdminTrainingScenario(scenarioId: string) {
  return api.delete<{ ok: boolean }>(
    `/api/hatch/admin/training-scenarios/${encodeURIComponent(scenarioId)}`,
  );
}
