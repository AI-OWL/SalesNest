export type HeroChartWindowKey = '30d' | '90d' | 'ytd' | 'custom';

export type ImprovementMetricKey = 'readiness' | 'practice' | 'completion';

export type RepOption = {
  user_id: string;
  full_name: string;
  email?: string | null;
  progress_percent?: number | null;
  initials: string;
  status?: string | null;
};

export type RepImprovementPoint = {
  date: string;
  raw_value: number | null;
  sample_size: number;
};

export type RepImprovementSeries = {
  user_id: string;
  label: string;
  initials: string;
  email?: string | null;
  current_value: number | null;
  delta_vs_start: number | null;
  points: RepImprovementPoint[];
};

export type ImprovementMetricOption = {
  key: ImprovementMetricKey | string;
  label: string;
  unit: string;
  description: string;
};

export type RepImprovementResponse = {
  metric: string;
  metric_label: string;
  unit: string;
  window: { start: string; end: string };
  time_window: string;
  selected_user_ids: string[];
  series: RepImprovementSeries[];
  reps: RepOption[];
  insufficient_data: boolean;
  insufficient_data_message: string | null;
  available_metrics: ImprovementMetricOption[];
};

/** Legacy hero-chart types (org metrics) — kept for API compatibility. */
export type HeroChartMetricKey =
  | 'close_rate'
  | 'ramp_speed'
  | 'practice_activity'
  | 'revenue_per_rep'
  | 'readiness_score';

export type ChartPoint = {
  date: string;
  raw_value: number | null;
  indexed_value: number | null;
  sample_size: number;
};

export type ChartSeries = {
  metric_key: string;
  label: string;
  unit: string;
  current_value: number | null;
  delta_vs_previous_period: number | null;
  points: ChartPoint[];
  annotations: { date: string; label: string; source?: string | null }[];
};

export type HeroChartResponse = {
  mode: 'raw' | 'indexed';
  window: { start: string; end: string };
  aggregation: 'org_level' | 'cohort';
  series: ChartSeries[];
  dollar_impact_note: string | null;
  insufficient_data: boolean;
  insufficient_data_message: string | null;
  selected_metrics: string[];
  time_window: string;
};

export type ChartPreference = {
  selected_metrics: string[];
  time_window: HeroChartWindowKey;
  custom_window_start?: string | null;
  custom_window_end?: string | null;
  updated_at?: string | null;
};
