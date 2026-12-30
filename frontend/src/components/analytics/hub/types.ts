// Mirrors apps/api/app/features/analytics_hub/schemas.py.

export type DateRange = '7d' | '30d' | '90d' | 'custom';
export type Source = 'all' | 'practice' | 'real_calls';
export type Tab = 'revenue-activation' | 'teams' | 'reps' | 'real-calls' | 'courses';
export type GroupBy = 'rooftop' | 'role';
export type Viewer = 'rep' | 'manager' | 'owner';

export interface AnalyticsFilters {
  date_range: '7d' | '30d' | '90d' | 'custom';
  start_date: string | null;
  end_date: string | null;
  rooftop_id: string | null;
  role: string | null;
  source: 'all' | 'practice' | 'real_calls';
}

export interface Sampled {
  sample_size: number;
  low_confidence: boolean;
}

export interface MetaOut extends Sampled {
  start_date: string;
  end_date: string;
  granularity: 'day' | 'week';
  generated_at: string;
  practice_goal: number;
  score_target: number;
}

export interface RooftopOut {
  id: string;
  name: string;
}

export interface FilterOptionsOut {
  viewer: 'rep' | 'manager' | 'owner';
  rooftops: RooftopOut[];
  roles: string[];
  crm_connected: boolean;
  can_sync_crm: boolean;
}

export interface KpiOut extends Sampled {
  value: number | null;
  delta: number | null;
  unit: 'points' | 'currency' | 'deals' | 'days';
  empty_reason: string | null;
}

export interface RevenueKpisOut {
  practice_to_live_gap: KpiOut;
  pipeline_influenced: KpiOut;
  avg_ramp_days: KpiOut;
  conversion_lift: KpiOut;
}

export interface AnnotationOut {
  type: 'course_launch' | 'company_dna' | 'promotion' | 'crm_spike' | 'score_shift';
  label: string;
  description: string;
}

export interface TimelinePointOut extends Sampled {
  bucket: string;
  units_closed: number | null;
  revenue_closed: number | null;
  avg_practice_score: number | null;
  avg_call_score: number | null;
  event_annotations: AnnotationOut[];
}

export interface FunnelStageOut extends Sampled {
  stage: 'lead' | 'appointment' | 'show' | 'closed_won';
  coached_cohort: number | null;
  low_practice_cohort: number | null;
}

export interface CohortPointOut extends Sampled {
  rep_id: string;
  name: string;
  practice_sessions: number;
  close_rate: number;
  cohort: 'coached' | 'low_practice';
}

export interface RevenueActivationOut {
  meta: MetaOut;
  crm_connected: boolean;
  crm_deals: number;
  crm_deals_attributed: number;
  outcome_source: 'crm' | 'calls' | null;
  kpis: RevenueKpisOut;
  timeline: TimelinePointOut[];
  conversion_funnel: FunnelStageOut[];
  cohort_scatter: CohortPointOut[];
}

export interface CrmSyncOut {
  synced: number;
  attributed: number;
}

export interface SparkPointOut extends Sampled {
  ts: string;
  score: number;
}

export interface TeamRowOut extends Sampled {
  id: string;
  name: string;
  total_reps: number;
  active_reps: number;
  goal_attainment_pct: number | null;
  avg_practice_score: number | null;
  avg_call_score: number | null;
  top_skill_gap: string | null;
  manager_review_rate_pct: number | null;
  auto_roleplays_assigned: number;
  reviewed_calls: number;
  auto_roleplays_completed: number;
  unreviewed_flagged_calls: number;
  sparkline_points: SparkPointOut[];
}

export interface CoachingAuditOut extends Sampled {
  reviewed_calls: number;
  auto_roleplays_assigned: number;
  auto_roleplays_completed: number;
  unreviewed_flagged_calls: number;
}

export interface DataCoverageOut {
  total_calls: number;
  total_roleplays: number;
  crm_connected: boolean;
}

export interface StoreBenchmarkOut extends Sampled {
  avg_practice_score: number | null;
  avg_call_score: number | null;
  top_20_score: number | null;
}

export interface TeamsOut {
  meta: MetaOut;
  group_by: 'rooftop' | 'role';
  rows: TeamRowOut[];
  coaching_audit: CoachingAuditOut;
  data_coverage: DataCoverageOut;
  benchmark: StoreBenchmarkOut;
}

export interface RepRowOut extends Sampled {
  rep_id: string;
  full_name: string;
  avatar_url: string | null;
  role: string;
  rooftop_name: string;
  hatch_progress_pct: number | null;
  practice_sessions: number;
  avg_practice_score: number | null;
  avg_call_score: number | null;
  score_delta_30d: number | null;
  top_skill_gap: string | null;
}

export interface RepsOut {
  meta: MetaOut;
  reps: RepRowOut[];
}

export interface CurvePointOut extends Sampled {
  bucket: string;
  practice_score: number | null;
  real_call_score: number | null;
  store_top_20_benchmark: number | null;
}

export interface SkillOut extends Sampled {
  key: string;
  label: string;
  score: number | null;
}

export interface DeliveryOut extends Sampled {
  talk_to_listen_ratio: number | null;
  speaking_pace_wpm: number | null;
  filler_words_per_min: number | null;
  tone_score: number | null;
}

export interface ClosedLoopOut {
  call_evaluation_id: string;
  call_at: string;
  client_name: string | null;
  flag_reason: string | null;
  call_score: number | null;
  roleplay_assignment_id: string;
  roleplay_title: string;
  assigned_at: string;
  status: 'assigned' | 'overdue' | 'completed';
  completed_at: string | null;
  completion_score: number | null;
  subsequent_call_score: number | null;
  subsequent_call_at: string | null;
}

export interface RepDetailOut {
  meta: MetaOut;
  rep: RepRowOut;
  curve_start: string;
  curve_end: string;
  improvement_curve: CurvePointOut[];
  skill_radar: SkillOut[];
  delivery_metrics: DeliveryOut;
  closed_loop_history: ClosedLoopOut[];
}

export interface ChannelPointOut extends Sampled {
  bucket: string;
  source_tool: string;
  total_calls: number;
  flagged_calls: number;
}

export interface ObjectionOut extends Sampled {
  category: string;
  mention_count: number;
  recovery_rate_pct: number | null;
  lost_deal_count: number;
  estimated_gross_risk: number | null;
}

export interface WhisperImpactOut extends Sampled {
  triggered_count: number;
  accepted_count: number;
  assisted_recovery_pct: number | null;
  unassisted_recovery_pct: number | null;
}

export interface FlaggedCallOut {
  call_evaluation_id: string;
  rep_id: string;
  rep_name: string;
  client_name: string | null;
  source_tool: string;
  occurred_at: string;
  overall_score: number | null;
  flag_reason: string;
  quote: string | null;
  quote_offset_seconds: number | null;
  can_generate_roleplay: boolean;
  assigned_scenario_id: string | null;
  captured: boolean;
}

export interface FlaggedFeedOut {
  items: FlaggedCallOut[];
  page: number;
  page_size: number;
  total: number;
}

export interface RealCallsOut {
  meta: MetaOut;
  channel_volume: ChannelPointOut[];
  top_objections: ObjectionOut[];
  whisper_impact: WhisperImpactOut | null;
  flagged_feed: FlaggedFeedOut;
}

export interface CourseRowOut extends Sampled {
  course_id: string;
  title: string;
  assigned_count: number;
  completion_pct: number | null;
  first_try_pass_pct: number | null;
  avg_retries: number | null;
  test_out_count: number;
  pre_course_call_score: number | null;
  post_course_call_score: number | null;
  lift_pts: number | null;
  lift_sample_size: number;
}

export interface HatchStepOut extends Sampled {
  step: number;
  module: string;
  assigned: number;
  started: number;
  completed: number;
  retries: number;
}

export interface HatchFunnelOut {
  course_id: string;
  title: string;
  steps: HatchStepOut[];
}

export interface CoursesOut {
  meta: MetaOut;
  courses: CourseRowOut[];
  hatch_funnel: HatchFunnelOut[];
}

