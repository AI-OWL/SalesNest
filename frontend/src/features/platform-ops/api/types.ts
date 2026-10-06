export type TrendDirection = 'up' | 'down' | 'flat' | 'unknown';
export type SystemStatus = 'healthy' | 'degraded' | 'down';

export type DashboardKpi = {
  key: string;
  label: string;
  value: string;
  hint: string;
  trend_direction: TrendDirection;
  trend_pct: number | null;
  badge: string | null;
  alert: boolean;
};

export type DashboardOverview = {
  kpis: DashboardKpi[];
  monthly_activity: { month: string; new_clients: number; training_sessions: number }[];
  weekly_engagement: { week: string; active_users: number }[];
  health_segments: { segment: string; label: string; count: number }[];
  recent_activity: {
    id: string;
    title: string;
    subtitle: string;
    occurred_at: string;
    href: string | null;
    amount_label: string | null;
  }[];
  system_status: SystemStatus;
  generated_at: string;
};

export type LifecycleStatus = 'prospect' | 'onboarding' | 'active' | 'at_risk' | 'suspended';
export type HealthStatus = 'healthy' | 'moderate' | 'at_risk' | 'suspended' | 'unknown';

export type ClientListItem = {
  id: string;
  name: string;
  industry: string | null;
  team_size: number | null;
  team_member_count: number;
  lifecycle: LifecycleStatus;
  health: HealthStatus;
  plan_type: string;
  subscription_status: string;
  pipeline_status: string;
  onboarding_stage: string;
  onboarding_progress_pct: number;
  dna_completeness_score: number;
  created_at: string;
};

export type ClientsResponse = {
  items: ClientListItem[];
  total: number;
  page: number;
  limit: number;
};

export type ClientFilters = {
  page?: number;
  limit?: number;
  search?: string;
};

export type RiskLevel = 'healthy' | 'watch' | 'at_risk' | 'critical';

export type OrgEngagement = {
  organization_id: string;
  organization_name: string;
  industry: string | null;
  health_score: number;
  risk_level: RiskLevel;
};

export type OrgEngagementListResponse = {
  items: OrgEngagement[];
  total: number;
  page: number;
  limit: number;
};

export type EngagementOverview = {
  total_orgs: number;
  healthy_orgs: number;
  at_risk_orgs: number;
  platform_dau: number;
  platform_wau: number;
  platform_mau: number;
  avg_health_score: number;
  avg_completion_rate_pct: number;
  active_at_risk_rules: number;
};

export type QuotaStatus = 'healthy' | 'warning' | 'overage' | 'unlimited';

export type OrgMetering = {
  organization_id: string;
  organization_name: string;
  industry: string | null;
  plan_type: string;
  total_cost_usd: number;
  mtd_cost_usd: number;
  token_count: number;
  event_count: number;
  quota: { status: QuotaStatus; used_pct: number };
  anomaly_count: number;
};

export type OrgMeteringListResponse = {
  items: OrgMetering[];
  total: number;
  page: number;
  limit: number;
};

export type MeteringOverview = {
  total_cost_usd: number;
  mtd_cost_usd: number;
  total_tokens: number;
  total_events: number;
  org_count: number;
  orgs_with_usage: number;
  orgs_in_overage: number;
  orgs_near_quota: number;
  active_anomalies: number;
  top_spending_org: string | null;
  top_spending_org_cost_usd: number;
  avg_cost_per_org_usd: number;
};

export type GenerationJob = {
  id: string;
  source: string;
  status: string;
  progress_pct: number;
  organization_name: string | null;
  module_title: string | null;
  error: string | null;
  created_at: string;
  duration_seconds: number;
  is_stalled: boolean;
};

export type GenerationJobsListResponse = {
  items: GenerationJob[];
  total: number;
  page: number;
  limit: number;
};

export type GenerationOverview = {
  failed_jobs: number;
  stalled_jobs: number;
  quality_issues: number;
  active_generations: number;
  telemetry: {
    queued_count: number;
    running_count: number;
    failed_count: number;
    stalled_count: number;
    worker_healthy: boolean;
  };
};

export type SupportTicket = {
  ticket_id: string;
  subject: string;
  status: string;
  priority: string;
  organization_name: string | null;
  created_at: string;
  sla_breached: boolean;
};

export type SupportTicketListResponse = {
  items: SupportTicket[];
  total: number;
  page: number;
  limit: number;
};

export type SupportOverview = {
  total_tickets: number;
  open_tickets: number;
  sla_breached: number;
  unassigned: number;
  by_priority: Record<string, number>;
  avg_first_response_hours: number | null;
};

export type ReliabilityOverview = {
  overall_status: string;
  open_incidents: number;
  failed_jobs_24h: number;
  integration_errors: number;
  critical_audit_7d: number;
  disabled_flags: number;
  db_latency_ms: number;
};

export type PlatformNotification = {
  id: string;
  title: string;
  body: string;
  severity: string;
  status: 'unread' | 'read';
  created_at: string;
  href?: string | null;
};

export type NotificationListResponse = {
  items: PlatformNotification[];
  unread_count: number;
};

export type PeopleRole = 'owner' | 'admin' | 'manager' | 'salesrep' | 'rep';

export type PendingInvitation = {
  id: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  expires_at: string;
};

export type TeamMember = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  created_at: string;
  last_login_at: string | null;
  onboarding_completed: boolean;
  invite_status: string | null;
};

export type PeopleResponse = {
  team_members: TeamMember[];
  pending_invitations: PendingInvitation[];
  member_count: number;
  pending_count: number;
};

export type InvitePersonPayload = {
  email: string;
  full_name?: string;
  role: PeopleRole | string;
  send_email?: boolean;
};

export type InvitePersonResponse = {
  invitation: PendingInvitation;
  invite_url: string;
  email_sent: boolean;
  temporary_password: string | null;
};

export type BulkInvitePayload = {
  rows: { email: string; role: string; full_name?: string }[];
  send_email?: boolean;
};

export type BulkInviteResponse = {
  results: { email: string; ok: boolean; error: string | null }[];
  succeeded: number;
  failed: number;
};

export type InfraSourceStatus = 'live' | 'estimated' | 'unavailable';

export type InfraKpiKey =
  | 'total_mtd'
  | 'aws'
  | 'llm_api'
  | 'supabase'
  | 'projected_eom';

export type CostSeriesPoint = {
  date: string;
  amount_usd: number;
  label?: string | null;
};

export type CostLineItem = {
  id: string;
  category: string;
  service: string;
  amount_usd: number;
  share_pct: number;
  source: InfraSourceStatus;
  hint?: string | null;
};

export type InfraKpi = {
  key: InfraKpiKey;
  label: string;
  value: string;
  hint: string;
  amount_usd: number;
  trend_direction: TrendDirection;
  trend_pct: number | null;
  alert: boolean;
  source: InfraSourceStatus;
};

export type InfraCostOverview = {
  kpis: InfraKpi[];
  daily_total: CostSeriesPoint[];
  by_category: CostLineItem[];
  aws_status: InfraSourceStatus;
  supabase_status: InfraSourceStatus;
  llm_status: InfraSourceStatus;
  forecast_narrative: string;
  assumptions: string[];
  generated_at: string;
};

export type InfraKpiDetail = {
  key: InfraKpiKey;
  title: string;
  subtitle: string;
  why: string;
  amount_usd: number;
  source: InfraSourceStatus;
  stats: { label: string; value: string }[];
  series: CostSeriesPoint[];
  line_items: CostLineItem[];
  assumptions: string[];
  narrative?: string | null;
};

export type DbKpi = {
  key: string;
  label: string;
  value: string;
  hint: string;
  amount: number;
};

export type DbTableStat = {
  id: string;
  table_name: string;
  reads: number;
  writes: number;
  inserts: number;
  updates: number;
  deletes: number;
  live_rows: number;
  size_bytes: number;
  size_label: string;
  share_pct: number;
  est_cost_usd: number;
};

export type DbClientHit = {
  id: string;
  client_ip: string;
  db_user?: string | null;
  application_name?: string | null;
  state?: string | null;
  wait_event_type?: string | null;
  query_preview?: string | null;
  hit_count: number;
  first_seen?: string | null;
  last_seen?: string | null;
  est_cost_usd: number;
  source: 'live' | 'sampled';
};

export type DbTelemetry = {
  status: InfraSourceStatus;
  message: string;
  database_name: string;
  stats_reset_at?: string | null;
  plan_mtd_usd: number;
  plan_monthly_usd: number;
  cost_per_hit_usd: number;
  cost_per_1k_hits_usd: number;
  reads_per_sec: number;
  writes_per_sec: number;
  hits_per_sec: number;
  kpis: DbKpi[];
  top_tables: DbTableStat[];
  active_clients: DbClientHit[];
  ip_clients: DbClientHit[];
  assumptions: string[];
  generated_at: string;
};

export type VoiceLeadStatus = 'pending' | 'verified' | 'in_call' | 'completed';

export type VoiceLead = {
  id: string;
  email: string;
  phone_e164: string;
  domain_id: string;
  domain_label: string;
  scenario_id: string;
  scenario_label: string;
  buyer_name: string;
  status: VoiceLeadStatus | string;
  code_expired: boolean;
  email_delivered: boolean;
  sms_delivered: boolean;
  captured_at: string | null;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  verified_at: string | null;
  call_started_at: string | null;
  call_ended_at: string | null;
  call_duration_seconds: number | null;
  last_code_sent_at: string | null;
};

export type VoiceLeadListResponse = {
  items: VoiceLead[];
  total: number;
  page: number;
  limit: number;
  summary: {
    captured: number;
    verified: number;
    calls_started: number;
    calls_completed: number;
  };
  domains: { id: string; label: string }[];
};

export type VoiceLeadFilters = {
  page?: number;
  limit?: number;
  domain?: string;
  status?: string;
  q?: string;
};
