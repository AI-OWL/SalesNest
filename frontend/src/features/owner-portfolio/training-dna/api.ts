import { api } from '@/lib/api/authFetch';

export type FreshnessStatus = 'current' | 'aging' | 'stale' | 'gap';
export type FreshnessReasonType = 'time_based' | 'signal_based';
export type FrequencyTrend = 'rising' | 'falling' | 'stable';
export type HeatCellLevel = 'strong' | 'moderate' | 'weak' | 'insufficient';
export type DnaCategory = 'product' | 'persona' | 'objection' | 'competitive';
export type SuggestedActionRoute = 'coaching' | 'module_library' | 'briefing_approvals';

export type TrainingDnaStore = {
  id: string;
  name: string;
  brand?: string | null;
  region?: string | null;
  city?: string | null;
};

export type FreshnessReason = {
  type: FreshnessReasonType | string;
  detail: string;
};

export type DnaStoreCustomization = {
  store_id: string;
  store_name: string;
  is_customized: boolean;
  customized_at?: string | null;
  customized_by?: string | null;
  behind_master: boolean;
  drift_reason?: string | null;
};

export type DnaVersion = {
  version_id: string;
  edited_at: string;
  edited_by: string;
  change_summary: string;
  content_snapshot: string;
};

export type DnaPendingApproval = {
  route: string;
  href: string;
  label: string;
  reason: string;
};

export type DnaContentItem = {
  id: string;
  category: DnaCategory | string;
  title: string;
  content: string;
  freshness_status: FreshnessStatus | string;
  freshness_reason?: FreshnessReason | null;
  last_edited_at?: string | null;
  last_edited_by?: string | null;
  store_customizations: DnaStoreCustomization[];
  customization_summary: { customized: number; total: number };
  version_history: DnaVersion[];
  is_gap: boolean;
  modules_referencing: number;
  pending_approval?: DnaPendingApproval | null;
  behind_master_count: number;
};

export type DnaSummary = {
  counts_by_category: Record<string, number>;
  freshness_pct: number;
  current_count: number;
  aging_count: number;
  stale_count: number;
  gap_count: number;
  tracked_count: number;
  total_count: number;
  headline: string;
};

export type ModuleTags = {
  objection_type?: string | null;
  product_line?: string | null;
  onboarding_stage?: string | null;
};

export type HatchModule = {
  id: string;
  title: string;
  tags: ModuleTags;
  content_preview: string;
  completion_rate: number;
  completion_trend: number;
  avg_quiz_score: number;
  avg_roleplay_pass_rate: number;
  pass_rate_history: number[];
  store_adoption: { store_id: string; store_name: string; is_active: boolean }[];
  adoption_count: number;
  store_count: number;
  store_performance: {
    store_id: string;
    store_name: string;
    completion_rate: number;
    quiz_score: number;
    roleplay_pass_rate: number;
    completions: number;
    is_active: boolean;
  }[];
  flagged_for_review: boolean;
  flag_reason?: string | null;
  gathering_data: boolean;
  gathering_reason?: string | null;
  unadopted: boolean;
  unadopted_reason?: string | null;
  related_objection_category_id?: string | null;
  related_objection_name?: string | null;
  published_at: string;
  last_updated_at: string;
  recently_updated: boolean;
  total_completions: number;
};

export type ModulesSummary = {
  total_modules: number;
  flagged_count: number;
  avg_completion_rate: number;
  avg_roleplay_pass_rate: number;
};

export type ObjectionCategory = {
  id: string;
  name: string;
  store_performance: {
    store_id: string;
    store_name: string;
    pass_rate?: number | null;
    attempt_volume: number;
    level: HeatCellLevel | string;
    trend_90d: number[];
    trend_delta: number;
    trend_direction: string;
  }[];
  portfolio_avg_pass_rate: number;
  portfolio_trend_90d: number[];
  portfolio_trend_delta: number;
  portfolio_trend_direction: string;
  frequency_trend: FrequencyTrend | string;
  frequency_data_90d: number[];
  weak_store_count: number;
  weak_reps_per_store: {
    store_id: string;
    store_name: string;
    rep_id: string;
    rep_name: string;
    pass_rate: number;
    attempts: number;
  }[];
  related_module_ids: string[];
  related_module_title?: string | null;
  is_new: boolean;
};

export type HeatmapCell = {
  store_id: string;
  objection_category_id: string;
  pass_rate?: number | null;
  attempt_volume: number;
  level: HeatCellLevel | string;
  trend_delta: number;
  trend_direction: string;
};

export type ObjectionHeatmap = {
  stores: { id: string; name: string; brand?: string | null; region?: string | null }[];
  rows: {
    objection_category_id: string;
    name: string;
    cells: HeatmapCell[];
    portfolio_avg_pass_rate: number;
    portfolio_trend_direction: string;
    portfolio_trend_delta: number;
    portfolio_trend_90d: number[];
    frequency_trend: string;
    weak_store_count: number;
  }[];
  column_summary: { store_id: string; avg_pass_rate?: number | null }[];
};

export type ObjectionCellDetail = {
  objection_category_id: string;
  objection_name: string;
  store_id: string;
  store_name?: string | null;
  pass_rate?: number | null;
  attempt_volume: number;
  level: string;
  cell_trend_90d: number[];
  cell_trend_delta: number;
  cell_trend_direction: string;
  frequency_trend: string;
  frequency_data_90d: number[];
  weak_reps: {
    store_id: string;
    store_name: string;
    rep_id: string;
    rep_name: string;
    pass_rate: number;
    attempts: number;
  }[];
  related_module_ids: string[];
  related_module_title?: string | null;
  weak_store_count: number;
  suggested_action: { route: string; label: string };
};

export type DnaDiff = {
  item_id: string;
  from_version_id: string;
  to_version_id: string;
  before: string;
  after: string;
  tokens: { op: string; text: string }[];
};

export type TrainingDna = {
  group_name: string;
  as_of: string;
  stores: TrainingDnaStore[];
  dna: { summary: DnaSummary; items: DnaContentItem[] };
  modules: {
    summary: ModulesSummary;
    items: HatchModule[];
    filter_options: {
      objection_types: string[];
      product_lines: string[];
      onboarding_stages: string[];
    };
  };
  objections: {
    summary: {
      category_count: number;
      weakest_name?: string | null;
      weakest_avg: number | null;
      market_signal_count: number;
      market_signal_names: string[];
    };
    categories: ObjectionCategory[];
    heatmap: ObjectionHeatmap;
  };
  flagged_stale_count: number;
  modules_flagged_count: number;
};

export const ownerTrainingDnaQueryKey = ['owner-training-dna'] as const;

export async function fetchTrainingDna() {
  return api.get<TrainingDna>('/api/owner/training-dna');
}

export async function restoreDnaVersion(itemId: string, versionId: string, confirmed: boolean) {
  return api.post<TrainingDna>(`/api/owner/training-dna/dna/${itemId}/restore`, {
    version_id: versionId,
    confirmed,
  });
}

export async function fetchDnaDiff(
  itemId: string,
  fromVersionId: string,
  toVersionId: string,
) {
  return api.post<DnaDiff>(`/api/owner/training-dna/dna/${itemId}/diff`, {
    from_version_id: fromVersionId,
    to_version_id: toVersionId,
  });
}

export async function fetchObjectionCell(categoryId: string, storeId: string) {
  return api.get<ObjectionCellDetail>(
    `/api/owner/training-dna/objections/${categoryId}/stores/${storeId}`,
  );
}
