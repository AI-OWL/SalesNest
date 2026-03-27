/**
 * Hatch Admin API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api, authFetch } from '@/lib/api/authFetch';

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

/** Upload a company document (PDF or DOCX); returns extracted text for Company DNA. */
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

export async function getEnhancedDashboard() {
  return api.get<EnhancedDashboardData>('/api/hatch/admin/dashboard/enhanced');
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
