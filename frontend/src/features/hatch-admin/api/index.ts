/**
 * Hatch Admin API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';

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
  sales_outcomes: string[] | null;
  product_description: string | null;
  core_value_proposition: string | null;
  common_objections: string[] | null;
  common_buying_scenarios: string[] | null;
  training_duration: string | null;
  training_mix: { reading: number; ai_calls: number; quizzes: number } | null;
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
  sales_outcomes?: string[];
  product_description?: string;
  core_value_proposition?: string;
  common_objections?: string[];
  common_buying_scenarios?: string[];
  training_duration?: 'fast_track' | 'standard' | 'deep_ramp';
  training_mix?: { reading: number; ai_calls: number; quizzes: number };
  min_ai_calls?: number;
  min_passing_score?: number;
  must_complete_all_modules?: boolean;
  can_skip_optional?: boolean;
  can_retry_failed?: boolean;
}

export interface ChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  order: number;
  route: string;
}

export interface ChecklistData {
  items: ChecklistItem[];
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

export async function getHatchConfig() {
  return api.get<HatchConfig>('/api/hatch/admin/config');
}

export async function saveHatchConfig(data: HatchConfigInput) {
  return api.post<HatchConfig>('/api/hatch/admin/config', data);
}

export async function getChecklist() {
  return api.get<ChecklistData>('/api/hatch/admin/checklist');
}

export async function triggerCurriculumGeneration() {
  return api.post<{ success: boolean; message: string }>(
    '/api/hatch/admin/generate-curriculum'
  );
}

export async function getDashboard() {
  return api.get<DashboardData>('/api/hatch/admin/dashboard');
}
