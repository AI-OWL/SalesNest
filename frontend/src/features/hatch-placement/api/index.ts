/**
 * Hatch Placement API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';

// --- Types ---

export interface CallScenarioPersonaConfig {
  name: string;
  role: string;
  company: string;
  personality: string;
  system_prompt: string;
}

export interface CallScenario {
  title: string;
  description: string;
  persona_config: CallScenarioPersonaConfig;
  objectives: string[];
  module_ids: string[];
  competency: string;
  duration_seconds: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correct_index: number;
  module_ids: string[];
  competency: string;
}

export interface PlacementConfig {
  id: string;
  course_id: string;
  organization_id: string;
  enabled: boolean;
  placement_threshold: number;
  quiz_questions: QuizQuestion[] | null;
  call_scenarios: CallScenario[] | null;
  never_skip_module_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface PlacementConfigInput {
  enabled?: boolean;
  placement_threshold?: number;
}

export interface NeverSkipModulesInput {
  module_ids: string[];
}

export interface PlacementAttempt {
  id: string;
  enrollment_id: string;
  user_id: string;
  status: string;
  quiz_submitted: boolean;
  quiz_score: number | null;
  quiz_module_scores: Record<string, number> | null;
  calls_completed: number;
  call_results: Array<{
    scenario_index: number;
    training_session_id: string;
    score: number;
    objectives_met: Record<string, boolean>;
    module_scores: Record<string, number>;
  }> | null;
  overall_module_scores: Record<string, number> | null;
  skipped_module_ids: string[];
  started_at: string;
  completed_at: string | null;
}

export interface StartPlacementInput {
  enrollment_id: string;
}

export interface QuizSubmitInput {
  answers: Array<{ question_index: number; selected: number }>;
}

export interface QuizSubmitResult {
  quiz_score: number;
  quiz_module_scores: Record<string, number>;
  total_correct: number;
  total_questions: number;
}

export interface CallStartResult {
  training_session_id: string;
  scenario: CallScenario;
  websocket_url: string;
}

export interface CallCompleteInput {
  training_session_id: string;
}

export interface CallCompleteResult {
  scenario_index: number;
  score: number;
  objectives_met: Record<string, boolean>;
  module_scores: Record<string, number>;
  calls_completed: number;
  total_calls: number;
}

export interface PlacementCompleteResult {
  overall_module_scores: Record<string, number>;
  skipped_module_ids: string[];
  skipped_module_count: number;
  total_modules: number;
  placement_threshold: number;
}

export interface PlacementResultsModuleEntry {
  module_id: string;
  title: string;
  score: number | null;
  threshold: number;
  skipped: boolean;
  never_skippable: boolean;
}

export interface PlacementResults {
  attempt: PlacementAttempt;
  modules: PlacementResultsModuleEntry[];
}

export interface AdminPlacementResultRow {
  user_id: string;
  user_name: string;
  user_email: string;
  attempt_id: string;
  status: string;
  quiz_score: number | null;
  calls_completed: number;
  skipped_count: number;
  total_modules: number;
  completed_at: string | null;
}

export interface AdminPlacementResults {
  results: AdminPlacementResultRow[];
  total_count: number;
}

// --- API Functions ---

// Config (Admin)
export async function getPlacementConfig() {
  return api.get<PlacementConfig>('/api/hatch/placement/config');
}

export async function savePlacementConfig(data: PlacementConfigInput) {
  return api.post<PlacementConfig>('/api/hatch/placement/config', data);
}

export async function generatePlacementContent() {
  return api.post<PlacementConfig>('/api/hatch/placement/config/generate');
}

export async function setNeverSkipModules(data: NeverSkipModulesInput) {
  return api.post<PlacementConfig>('/api/hatch/placement/config/never-skip', data);
}

// Attempt (Rep)
export async function getPlacementAttempt() {
  return api.get<PlacementAttempt>('/api/hatch/placement/attempt');
}

export async function startPlacement(data: StartPlacementInput) {
  return api.post<PlacementAttempt>('/api/hatch/placement/start', data);
}

export async function submitQuiz(data: QuizSubmitInput) {
  return api.post<QuizSubmitResult>('/api/hatch/placement/quiz/submit', data);
}

export async function startPlacementCall(scenarioIndex: number) {
  return api.post<CallStartResult>(
    `/api/hatch/placement/call/${scenarioIndex}/start`
  );
}

export async function completePlacementCall(
  scenarioIndex: number,
  data: CallCompleteInput
) {
  return api.post<CallCompleteResult>(
    `/api/hatch/placement/call/${scenarioIndex}/complete`,
    data
  );
}

export async function completePlacement() {
  return api.post<PlacementCompleteResult>('/api/hatch/placement/complete');
}

export async function getPlacementResults() {
  return api.get<PlacementResults>('/api/hatch/placement/results');
}

// Admin
export async function getAdminPlacementResults() {
  return api.get<AdminPlacementResults>('/api/hatch/placement/admin/results');
}
