export type SuiteWindow = '7d' | '30d' | '90d' | 'ytd' | '12m';

export type InsightCardResponse = {
  items: { label: string; sentence: string; metric_key: string }[];
  generated_at: string;
  since: string;
  empty_message: string | null;
  sample_size: number;
};

export type FunnelResponse = {
  stages: { key: string; label: string; count: number }[];
  conversions: { from_key: string; to_key: string; pct: number | null }[];
  dropped_count: number;
  sample_size: number;
  empty_message: string | null;
  window: string;
};

export type TeamPerformanceResponse = {
  reps: {
    user_id: string;
    name: string;
    status: 'at_risk' | 'ramping' | 'on_track';
    score: number | null;
    score_delta: number | null;
    last_active_at: string | null;
    pipeline_amount: number | null;
    sample_size: number;
  }[];
  sample_size: number;
  empty_message: string | null;
  window: string;
};

export type RampingResponse = {
  trend: { date: string; value: number; sample_size: number }[];
  active_hires: {
    user_id: string;
    name: string;
    weeks_elapsed: number;
    benchmark_weeks: number;
    progress_pct: number | null;
    on_plan: boolean;
  }[];
  sample_size: number;
  empty_message: string | null;
  hidden: boolean;
  window: string;
  avg_ramp_weeks: number | null;
  avg_ramp_delta: number | null;
};

export type ThroughputResponse = {
  sessions_started: number;
  sessions_completed: number;
  completion_rate_pct: number | null;
  avg_sessions_per_active_rep_per_week: number | null;
  busy_hours: { label: string; count: number }[];
  busy_days: { label: string; count: number }[];
  archetypes: { name: string; count: number }[];
  least_used_archetype: string | null;
  sample_size: number;
  empty_message: string | null;
  window: string;
  completion_delta: number | null;
};

export type SkillGapsResponse = {
  team_weakest_dimension: string | null;
  dimensions: {
    key: string;
    label: string;
    below_target_count: number;
    rep_count: number;
    below_target_pct: number | null;
  }[];
  per_rep: {
    user_id: string;
    name: string;
    weakest_dimension: string;
    score: number | null;
  }[];
  heatmap: {
    user_id: string;
    name: string;
    dimension: string;
    score: number | null;
    band: 'strong' | 'ok' | 'weak' | 'none';
  }[];
  sample_size: number;
  empty_message: string | null;
  window: string;
};

export type OutcomeProofResponse = {
  practiced_close_rate_pct: number | null;
  no_practice_close_rate_pct: number | null;
  practiced_sample_size: number;
  no_practice_sample_size: number;
  min_sample_size: number;
  ready: boolean;
  empty_message: string | null;
  window: string;
};

export type EngagementResponse = {
  drops_posted: number;
  cred_awarded: number;
  most_reacted_drop: string | null;
  follow_edges: number;
  sample_size: number;
  empty_message: string | null;
  window: string;
  drops_delta: number | null;
};

export type ContentHealthResponse = {
  states: { key: 'verified' | 'likely' | 'disputed' | 'unknown'; label: string; count: number }[];
  unresolved_conflicts: number;
  flagged: { field_key: string; field_label: string; state: string }[];
  all_current: boolean;
  sample_size: number;
  empty_message: string | null;
  window: string;
};

export type AssignmentsResponse = {
  assignments: {
    assignment_id: string;
    title: string;
    due_at: string | null;
    completions: { user_id: string; name: string; status: string }[];
    completed_count: number;
    total_count: number;
  }[];
  sample_size: number;
  empty_message: string | null;
  window: string;
};

export type LocationComparisonResponse = {
  locations: {
    dealership_id: string;
    name: string;
    momentum_score: number | null;
    risk_rank: number;
    sample_size: number;
  }[];
  sample_size: number;
  hidden: boolean;
  empty_message: string | null;
  window: string;
};
