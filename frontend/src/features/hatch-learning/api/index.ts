/**
 * Hatch Learning API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';
import type { ContentBlockType } from '@/store/hatchCourseStore';

// --- Types ---

export type { ContentBlockType };

export interface ContentBlock {
  id: string;
  block_type: ContentBlockType;
  order_index: number;
  title: string | null;
  content: Record<string, unknown> | null;
  is_completed: boolean;
}

export interface ModuleSummary {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  status: string;
  progress_status: string;
  blocks_completed: number;
  blocks_total: number;
}

export interface Enrollment {
  id: string;
  course_id: string;
  course_title: string;
  course_description: string | null;
  course_version: string | null;
  status: string;
  enrolled_at: string;
  started_at: string | null;
  completed_at: string | null;
  graduated_at: string | null;
  modules: ModuleSummary[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
}

export interface ModuleDetail {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, unknown> | null;
  assessment_quiz_config: Record<string, unknown> | null;
  content_blocks: ContentBlock[];
  progress_status: string;
  blocks_completed: string[];
  milestone_call_passed: boolean | null;
  milestone_call_score: number | null;
  milestone_call_attempts: number;
  assessment_quiz_passed: boolean | null;
  assessment_quiz_score: number | null;
  assessment_quiz_attempts: number;
  time_spent_seconds: number;
}

export interface QuizAnswer {
  question_id: string;
  selected_answer: string;
}

export interface QuizResult {
  score: number;
  passed: boolean;
  total_questions: number;
  correct_answers: number;
  feedback: Record<string, unknown> | null;
}

export interface CallStartResult {
  call_attempt_id: string;
  training_session_id: string | null;
  ws_url: string | null;
  persona_name: string | null;
  objectives: string[];
}

export interface CallCompleteResult {
  passed: boolean;
  score: number;
  objectives_met: Record<string, unknown> | null;
  attempts: number;
}

export interface ModuleCompleteResult {
  module_id: string;
  module_title: string;
  status: string;
  next_module_id: string | null;
  is_last_module: boolean;
  course_completed: boolean;
}

export interface ProgressOverview {
  enrollment_id: string;
  course_title: string;
  status: string;
  modules: ModuleSummary[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
  total_time_spent_seconds: number;
}

export interface GraduateResult {
  success: boolean;
  message: string;
  graduated_at: string | null;
}

export interface DevResetResult {
  success: boolean;
  message: string;
}

export interface BlockCompleteResult {
  block_id: string;
  is_completed: boolean;
}

// --- API Functions ---

export async function getEnrollment() {
  return api.get<Enrollment>('/api/hatch/learn/enrollment');
}

export async function getModule(moduleId: string) {
  return api.get<ModuleDetail>(`/api/hatch/learn/modules/${moduleId}`);
}

export async function startModule(moduleId: string) {
  return api.post<ModuleDetail>(`/api/hatch/learn/modules/${moduleId}/start`);
}

export async function completeBlock(blockId: string) {
  return api.post<BlockCompleteResult>(`/api/hatch/learn/blocks/${blockId}/complete`);
}

export async function submitInlineQuiz(moduleId: string, blockId: string, answers: QuizAnswer[]) {
  return api.post<QuizResult>(
    `/api/hatch/learn/modules/${moduleId}/inline-quiz/${blockId}/submit`,
    { answers }
  );
}

export async function submitAssessmentQuiz(moduleId: string, answers: QuizAnswer[]) {
  return api.post<QuizResult>(
    `/api/hatch/learn/modules/${moduleId}/quiz/submit`,
    { answers }
  );
}

export async function startMilestoneCall(moduleId: string) {
  return api.post<CallStartResult>(
    `/api/hatch/learn/modules/${moduleId}/milestone-call/start`
  );
}

export async function completeMilestoneCall(
  moduleId: string,
  data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }
) {
  return api.post<CallCompleteResult>(
    `/api/hatch/learn/modules/${moduleId}/milestone-call/complete`,
    data
  );
}

export async function startInlineCall(moduleId: string, blockId: string) {
  return api.post<CallStartResult>(
    `/api/hatch/learn/modules/${moduleId}/inline-call/${blockId}/start`
  );
}

export async function completeInlineCall(
  moduleId: string,
  blockId: string,
  data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }
) {
  return api.post<CallCompleteResult>(
    `/api/hatch/learn/modules/${moduleId}/inline-call/${blockId}/complete`,
    data
  );
}

export async function completeModuleApi(moduleId: string) {
  return api.post<ModuleCompleteResult>(
    `/api/hatch/learn/modules/${moduleId}/complete`
  );
}

export async function getProgress() {
  return api.get<ProgressOverview>('/api/hatch/learn/progress');
}

export async function graduate() {
  return api.post<GraduateResult>('/api/hatch/learn/graduate');
}

export async function devResetProgress() {
  return api.post<DevResetResult>('/api/hatch/learn/dev/reset');
}
