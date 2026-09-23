export type TrendDirection = 'up' | 'down' | 'flat' | 'unknown';
export type SystemStatus = 'healthy' | 'degraded' | 'down';
export type DataStatus = 'live' | 'partial' | 'unavailable';
export type AlertSeverity = 'p0' | 'p1' | 'warn' | 'info';
export type RoleView = 'all' | 'founder' | 'ceo' | 'cto' | 'cmo';
export type DateRangeKey = 'today' | '7d' | '30d' | 'qtd' | 'ytd';
export type Density = 'comfortable' | 'compact';

export type SparkPoint = { label: string; value: number };

export type KpiCard = {
  key: string;
  label: string;
  value: string;
  numeric_value: number;
  trend_pct: number | null;
  trend_direction: TrendDirection;
  insight_text: string;
  sparkline: SparkPoint[];
  alert: boolean;
  href: string;
  role_tags: RoleView[];
};

export type NamedPoint = { label: string; values: Record<string, number> };

export type SlicePoint = {
  name: string;
  value: number;
  share_pct: number;
  tone?: string | null;
  href?: string | null;
  id?: string | null;
};

export type RankedBarPoint = {
  id?: string | null;
  name: string;
  value: number;
  tone: string;
  href?: string | null;
  subtitle?: string | null;
};

export type ScatterPoint = {
  id?: string | null;
  name: string;
  x: number;
  y: number;
  tone: string;
  href?: string | null;
};

export type FunnelStage = { stage: string; count: number };

export type GaugeItem = {
  key: string;
  label: string;
  value: number;
  unit: string;
  threshold?: number | null;
  status: 'ok' | 'warn' | 'crit' | 'unavailable';
  insight_text: string;
};

export type HeatCell = { row: string; col: string; value: number };

export type IncidentBlock = {
  id: string;
  severity: string;
  service: string;
  title: string;
  opened_at: string;
  resolved_at?: string | null;
  href: string;
};

export type CommandAlert = {
  id: string;
  severity: AlertSeverity;
  module: string;
  message: string;
  created_at: string;
  href?: string | null;
  resolved: boolean;
  role_tags: RoleView[];
};

type ChartMeta = {
  insight_text: string;
  href: string;
  data_status: DataStatus;
  last_updated_at?: string | null;
};

export type ComboSeries = ChartMeta & {
  points: NamedPoint[];
  bar_keys: string[];
  line_keys: string[];
};

export type StackedSeries = ChartMeta & {
  points: NamedPoint[];
  keys: string[];
};

export type DonutChart = ChartMeta & { slices: SlicePoint[] };
export type FunnelChart = ChartMeta & { stages: FunnelStage[] };
export type RankedBars = ChartMeta & { bars: RankedBarPoint[] };
export type ScatterChart = ChartMeta & {
  points: ScatterPoint[];
  x_label: string;
  y_label: string;
};
export type GroupedBars = ChartMeta & { points: NamedPoint[]; keys: string[] };
export type Gauges = ChartMeta & { items: GaugeItem[] };
export type Heatmap = ChartMeta & { rows: string[]; cols: string[]; cells: HeatCell[] };
export type Timeline = ChartMeta & { items: IncidentBlock[]; window_days: number };

export type CommandCenterOverview = {
  range: DateRangeKey;
  generated_at: string;
  last_updated_at: string;
  system_status: SystemStatus;
  status_message: string;
  open_p0_p1: number;
  kpis: KpiCard[];
  revenue_vs_margin: ComboSeries;
  opex_stack: StackedSeries;
  revenue_concentration: DonutChart;
  client_funnel: FunnelChart;
  top_clients: RankedBars;
  profitability_map: ScatterChart;
  llm_by_provider: StackedSeries;
  llm_by_model: GroupedBars;
  llm_latency: Gauges;
  llm_errors: Heatmap;
  uptime: StackedSeries;
  cloud_spend: StackedSeries;
  live_gauges: Gauges;
  incident_timeline: Timeline;
  headcount: StackedSeries;
  attrition: ComboSeries;
  employee_cost: DonutChart;
  marketing_funnel: FunnelChart;
  cac_by_channel: RankedBars;
  ltv_cac: ComboSeries;
  alerts: CommandAlert[];
  unread_alert_count: number;
};

export type CommandCenterStatus = {
  system_status: SystemStatus;
  status_message: string;
  open_p0_p1: number;
  unread_alert_count: number;
  last_updated_at: string;
};

export type CommandCenterAlerts = {
  items: CommandAlert[];
  unread_count: number;
  last_updated_at: string;
};

export type CommandCenterDetail = {
  key: string;
  title: string;
  subtitle: string;
  primary_value: string;
  numeric_value: number;
  trend_pct: number | null;
  trend_direction: TrendDirection;
  why: string;
  stats: { label: string; value: string; hint?: string | null }[];
  series: { label: string; value: number }[];
  rows: {
    label: string;
    value: string;
    share_pct?: number | null;
    tone?: string | null;
    href?: string | null;
  }[];
  forecast_label?: string | null;
  forecast_value?: string | null;
  forecast_hint?: string | null;
  llm_insight?: string | null;
  used_llm: boolean;
  source_href: string;
  data_status: DataStatus;
  last_updated_at: string;
  range: DateRangeKey;
};

export const ZONE_IDS = [
  'business',
  'clients',
  'llm',
  'infra',
  'people',
  'marketing',
] as const;

export type ZoneId = (typeof ZONE_IDS)[number];
