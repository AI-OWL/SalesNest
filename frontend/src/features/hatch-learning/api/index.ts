/**
 * Hatch Learning API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';
import type { AuthFetchResult } from '@/lib/api/authFetch';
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
  is_locked?: boolean;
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
  is_locked?: boolean;
  blocks_completed: number;
  blocks_total: number;
  assessment_quiz_score?: number | null;
  mcq_score?: number | null;
  activity_score?: number | null;
  voice_score?: number | null;
  module_score?: number | null;
  last_touched_at?: string | null;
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
  experience_level?: string;
  veteran_fast_track_hint?: string | null;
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
  end_of_module_practice?: Record<string, unknown> | null;
  module_practice_progress?: Record<string, unknown> | null;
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
  xp_awarded?: number;
  xp_total?: number | null;
  achievements_unlocked?: string[];
}

export interface ProgressOverview {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  course_description?: string | null;
  status: string;
  completed_at?: string | null;
  modules: ModuleSummary[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
  total_time_spent_seconds: number;
  assigned_by?: string | null;
  due_date?: string | null;
}

export interface CourseMapModuleSummary {
  id: string;
  title: string;
  order_index: number;
  progress_status: string;
  blocks_completed?: number;
  blocks_total?: number;
}

export interface CourseMapProgress {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  status: string;
  completed_at?: string | null;
  modules: CourseMapModuleSummary[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
}

export function courseMapProgressToOverview(map: CourseMapProgress): ProgressOverview {
  return {
    enrollment_id: map.enrollment_id,
    course_id: map.course_id,
    course_title: map.course_title,
    course_description: null,
    status: map.status,
    completed_at: map.completed_at ?? null,
    completed_modules: map.completed_modules,
    total_modules: map.total_modules,
    progress_percent: map.progress_percent,
    total_time_spent_seconds: 0,
    modules: map.modules.map((m) => ({
      id: m.id,
      title: m.title,
      description: null,
      order_index: m.order_index,
      is_required: true,
      has_milestone_call: false,
      has_assessment_quiz: false,
      status: 'published',
      progress_status: m.progress_status,
      blocks_completed: Math.max(0, m.blocks_completed ?? 0),
      blocks_total: Math.max(0, m.blocks_total ?? 0),
    })),
  };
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

/* ─── AI COACH TYPES (v2 — AI decides everything) ───────────────────
 *
 * The frontend no longer pre-decides disc_type / difficulty / weak_module.
 * Raw module scores are sent to the backend; the AI model decides all of it
 * and returns a complete CoachingPlan including its own disc/difficulty pick.
 */

export interface RepHomeCoachingModuleSnapshot {
  title: string;
  progress_status: string;
  module_score: number | null;
  voice_score: number | null;
  assessment_quiz_score: number | null;
  mcq_score: number | null;
  activity_score: number | null;
  blocks_completed: number;
  blocks_total: number;
}

export interface RepHomeCoachingBriefRequest {
  course_progress_percent: number;
  practice_sessions_total: number;
  gamification_avg_score: number | null;
  modules_snapshot: RepHomeCoachingModuleSnapshot[];
}

/* Full plan — AI decides weak_module, disc_type, difficulty, and writes all copy */
export interface RepHomeCoachingBriefResponse {
  weak_module: string;
  disc_type: 'driver' | 'influencer' | 'steady' | 'conscientious';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  reason: string;
  scenario_title: string;
  buyer_snapshot: string;
  coaching_summary: string;
  do_this_next: string[];
  practice_script_starter: string;
  success_checks: string[];
}

// --- API Functions ---

function hatchEnrollmentQuery(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (options?.enrollmentId) params.set('enrollment_id', options.enrollmentId);
  if (options?.courseId) params.set('course_id', options.courseId);
  const q = params.toString();
  return q ? `?${q}` : '';
}

export async function getEnrollment(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
}) {
  return api.get<Enrollment>(`/api/hatch/learn/enrollment${hatchEnrollmentQuery(options)}`);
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

export interface PersonalizedQuizPayload {
  question: string;
  options: string[];
  correctIndex: number;
  feedbackRight?: string | null;
  feedbackWrong?: string | null;
  dynamicPerLearner?: boolean;
  questions?: Array<{
    question: string;
    options: string[];
    correctIndex?: number;
    correct_answer?: number;
    explanation?: string;
    feedbackRight?: string;
    feedbackWrong?: string;
  }>;
}

export async function fetchPersonalizedQuiz(moduleId: string, blockId: string) {
  return api.get<PersonalizedQuizPayload>(
    `/api/hatch/learn/modules/${moduleId}/blocks/${blockId}/personalized-quiz`
  );
}

export async function submitPersonalizedQuiz(
  moduleId: string,
  blockId: string,
  selectedIndex: number
) {
  return api.post<QuizResult>(
    `/api/hatch/learn/modules/${moduleId}/blocks/${blockId}/personalized-quiz/submit`,
    { selected_index: selectedIndex }
  );
}

// --- Lesson sequence (guided / open practice / check) ---

export type LessonStepAnswer = boolean | number | string | string[]

export interface LessonStepAttemptResult {
  step_type: string
  correct: boolean | null
  score: number | null
  explanation: string
  feedback: string
  tip: string
  exemplar: string
  criteria_met: string[]
  key_point_id: string
  recorded: boolean
}

export interface LessonKeyPointPerformance {
  key_point_id: string
  text: string
  lesson_title: string
  attempts: number
  correct: number
  accuracy: number
  weak: boolean
}

export interface LessonPerformance {
  lessons_total: number
  questions_answered: number
  questions_correct: number
  key_points: LessonKeyPointPerformance[]
  weak_areas: LessonKeyPointPerformance[]
}

export async function submitLessonStepAttempt(
  moduleId: string,
  payload: {
    blockId: string
    stepId: string
    questionId?: string | null
    answer?: LessonStepAnswer | null
    responseText?: string
    /** core_knowledge visual interactions (recorded, never graded). */
    interaction?: 'hotspot_view' | 'model_explore'
    hotspotId?: string
    /** open_practice answered on a generated variant: graded against these instead. */
    variant?: { scenario: string; prompt: string; criteria: string[]; exemplar: string }
  },
) {
  return api.post<LessonStepAttemptResult>(
    `/api/hatch/learn/modules/${moduleId}/lesson-steps/attempt`,
    {
      block_id: payload.blockId,
      step_id: payload.stepId,
      question_id: payload.questionId ?? null,
      answer: payload.answer ?? null,
      response_text: payload.responseText ?? '',
      ...(payload.interaction
        ? { interaction: payload.interaction, hotspot_id: payload.hotspotId ?? null }
        : {}),
      ...(payload.variant ? { variant: payload.variant } : {}),
    },
  )
}

export interface LessonStepVariant<T = Record<string, unknown>> {
  step_type: string
  /** guided/open practice step or one check question, same shape as the lesson payload. */
  item: T
  /** False when generation failed and the original was reshuffled. */
  fresh: boolean
}

/** After a miss: a new item on the same key point (new scenario, wording, option order). */
export async function fetchLessonStepVariant<T>(
  moduleId: string,
  payload: { blockId: string; stepId: string; questionId?: string | null; attempt: number },
) {
  return api.post<LessonStepVariant<T>>(
    `/api/hatch/learn/modules/${moduleId}/lesson-steps/variant`,
    {
      block_id: payload.blockId,
      step_id: payload.stepId,
      question_id: payload.questionId ?? null,
      attempt: payload.attempt,
    },
  )
}

export async function fetchLessonPerformance(moduleId: string) {
  return api.get<LessonPerformance>(`/api/hatch/learn/modules/${moduleId}/lesson-performance`)
}

export async function submitQuizSessionScore(
  moduleId: string,
  score: number,
  blockId?: string,
) {
  return api.post<{ ok: boolean; score: number }>(
    `/api/hatch/learn/modules/${moduleId}/quiz/session-score`,
    { score, block_id: blockId ?? null },
  )
}

export async function explainQuizChoice(
  moduleId: string,
  payload: {
    question: string
    options: string[]
    correctIndex: number
    chosenIndex: number
  },
) {
  return api.post<{ feedback: string; correct: boolean }>(
    `/api/hatch/learn/modules/${moduleId}/quiz/explain`,
    {
      question: payload.question,
      options: payload.options,
      correct_index: payload.correctIndex,
      chosen_index: payload.chosenIndex,
    },
  )
}

export async function reactToPractice(
  moduleId: string,
  payload: {
    outcome: 'wrong' | 'correct' | 'done'
    attempt: number
    blockId?: string
    blockType?: string
    title?: string
    instruction?: string
    choice?: string
    screenPayload?: Record<string, unknown>
  },
) {
  return api.post<{ reaction: string; guide: string; outcome: string }>(
    `/api/hatch/learn/modules/${moduleId}/practice/react`,
    {
      outcome: payload.outcome,
      attempt: payload.attempt,
      block_id: payload.blockId ?? '',
      block_type: payload.blockType ?? '',
      title: payload.title ?? '',
      instruction: payload.instruction ?? '',
      choice: payload.choice ?? '',
      payload: payload.screenPayload ?? {},
    },
  )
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

export async function startModulePractice(moduleId: string) {
  return api.post<CallStartResult>(
    `/api/hatch/learn/modules/${moduleId}/module-practice/start`
  );
}

export interface ModulePracticeCompleteApiResult {
  passed: boolean;
  attempts: number;
  last_score: number;
}

export async function completeModulePracticeApi(
  moduleId: string,
  data: { score: number; passed: boolean }
) {
  return api.post<ModulePracticeCompleteApiResult>(
    `/api/hatch/learn/modules/${moduleId}/module-practice/complete`,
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

export interface HatchEnrollmentModuleOutlineItem {
  id: string;
  title: string;
}

export interface HatchEnrollmentListItem {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  status: string;
  updated_at: string;
  /** Set by complete_module; absent when reassignment only marked status graduated. */
  completed_at?: string | null;
  module_count?: number;
  modules?: HatchEnrollmentModuleOutlineItem[];
  first_module_id?: string | null;
  completed_modules?: number;
  progress_percent?: number;
}

export async function listHatchEnrollments(options?: { view?: 'summary' | 'outline' }) {
  const view = options?.view ?? 'summary';
  return api.get<HatchEnrollmentListItem[]>(
    `/api/hatch/learn/enrollments?view=${encodeURIComponent(view)}`,
  );
}

/** Strip accidental query/hash suffixes (e.g. bad localStorage or double-proxied URLs). */
export function sanitizeHatchEnrollmentId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const id = trimmed.split('?')[0]?.split('#')[0]?.trim() ?? '';
  return id.length > 0 ? id : null;
}

export async function getProgress(options: {
  enrollmentId?: string | null;
  courseId?: string | null;
  view: 'course_map';
}): Promise<AuthFetchResult<CourseMapProgress>>;
export async function getProgress(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
  view?: 'full';
}): Promise<AuthFetchResult<ProgressOverview>>;
export async function getProgress(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
  view?: 'full' | 'course_map';
}): Promise<AuthFetchResult<ProgressOverview | CourseMapProgress>> {
  const params = new URLSearchParams();
  const enrollmentId = sanitizeHatchEnrollmentId(options?.enrollmentId);
  const courseId = options?.courseId?.trim().split('?')[0]?.split('#')[0]?.trim();
  if (enrollmentId) params.set('enrollment_id', enrollmentId);
  if (courseId) params.set('course_id', courseId);
  if ((options?.view ?? 'full') === 'course_map') {
    params.set('view', 'course_map');
  }
  const q = params.toString() ? `?${params.toString()}` : '';
  if ((options?.view ?? 'full') === 'course_map') {
    return api.get<CourseMapProgress>(`/api/hatch/learn/progress${q}`);
  }
  return api.get<ProgressOverview>(`/api/hatch/learn/progress${q}`);
}

export async function postRepHomeCoachingBrief(
  body: RepHomeCoachingBriefRequest,
  options?: { signal?: AbortSignal; timeoutMs?: number }
) {
  return api.post<RepHomeCoachingBriefResponse>(
    '/api/hatch/learn/rep-home/coaching-brief',
    body,
    {
      signal: options?.signal,
      timeoutMs: options?.timeoutMs ?? 90_000,
    }
  );
}

export async function graduate(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
}) {
  return api.post<GraduateResult>(
    `/api/hatch/learn/graduate${hatchEnrollmentQuery(options)}`,
  );
}

export interface CapstoneEligibilityResult {
  eligible: boolean;
  reason: string | null;
  passing_score: number;
  total_modules: number;
  modules_completed_before_final: number;
  last_module_title: string | null;
  digest_preview: string | null;
}

export interface CapstoneVoiceSessionResult {
  session_id: string;
  passing_score: number;
  message?: string;
}

export async function getCapstoneEligibility(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
}) {
  return api.get<CapstoneEligibilityResult>(
    `/api/hatch/learn/capstone/eligibility${hatchEnrollmentQuery(options)}`,
  );
}

export async function startCapstoneVoiceSession(options?: {
  enrollmentId?: string | null;
  courseId?: string | null;
}) {
  return api.post<CapstoneVoiceSessionResult>(
    `/api/hatch/learn/capstone/voice-session${hatchEnrollmentQuery(options)}`,
  );
}

export async function devResetProgress() {
  return api.post<DevResetResult>('/api/hatch/learn/dev/reset');
}

// --- Arena (Module 4) ---

export interface ArenaStartResponse {
  session: {
    situation_brief: Record<string, unknown>;
    call_setup: Record<string, unknown>;
    time_limit_seconds: number;
    stage: string;
    stage_title: string;
    attempt: number;
  };
  prospect_preview: { name: string; role: string; company: string; headline: string };
  progress: {
    stages: Array<{ stage: string; title: string; status: string; best_score: number; attempts: number; passed: boolean }>;
    total_sessions: number;
    graduated: boolean;
    current_stage?: string;
    current_stage_attempt?: number;
  };
}

export interface ArenaCallCompleteResponse {
  grade: {
    score: number;
    passed: boolean;
    strengths: string[];
    weaknesses: string[];
    specific_moments: unknown[];
    feedback_for_next_attempt: string;
  };
  mentor_config: Record<string, unknown>;
}

export interface ArenaMentorCompleteResponse {
  action: 'retry' | 'advance' | 'graduated' | 'forced_advance' | 'terminate';
  next_session: Record<string, unknown> | null;
  progress: ArenaStartResponse['progress'];
  graduated: boolean;
}

export async function arenaStart(moduleId: string) {
  return api.post<ArenaStartResponse>(`/api/hatch/learn/modules/${moduleId}/arena/start`);
}

export async function arenaGetSession(moduleId: string) {
  return api.get<{
    situation_brief: Record<string, unknown>;
    call_setup: Record<string, unknown>;
    time_limit_seconds: number;
    stage: string;
    stage_title: string;
    attempt: number;
    progress: ArenaStartResponse['progress'];
  }>(`/api/hatch/learn/modules/${moduleId}/arena/session`);
}

export async function arenaCallComplete(
  moduleId: string,
  data: { rep_transcript: unknown[]; bot_transcript: unknown[]; duration_seconds: number }
) {
  return api.post<ArenaCallCompleteResponse>(
    `/api/hatch/learn/modules/${moduleId}/arena/call-complete`,
    data
  );
}

export async function arenaMentorComplete(moduleId: string, data?: { mentor_transcript_summary?: string }) {
  return api.post<ArenaMentorCompleteResponse>(
    `/api/hatch/learn/modules/${moduleId}/arena/mentor-complete`,
    data ?? {}
  );
}

export async function arenaProgress(moduleId: string) {
  return api.get<{
    stages: ArenaStartResponse['progress']['stages'];
    total_sessions: number;
    graduated: boolean;
    prospect?: Record<string, unknown>;
    current_stage?: string;
    current_stage_attempt?: number;
  }>(`/api/hatch/learn/modules/${moduleId}/arena/progress`);
}

export interface ArenaMentorChatResponse {
  answer: string;
}

export async function arenaMentorChat(moduleId: string, question: string) {
  return api.post<ArenaMentorChatResponse>(
    `/api/hatch/learn/modules/${moduleId}/arena/mentor-chat`,
    { question }
  );
}

export interface ModuleAssessmentStatus {
  completed: boolean;
  best_score: number | null;
  session_id: string | null;
}

export async function fetchModuleAssessmentStatus(moduleId: string) {
  return api.get<ModuleAssessmentStatus>(
    `/api/hatch/learn/modules/${moduleId}/assessment-status`,
  );
}

export interface ModuleAssessmentMentorChatResponse {
  answer: string;
  overall_score?: number | null;
}

export async function moduleAssessmentMentorChat(
  moduleId: string,
  sessionId: string,
  question: string,
) {
  return api.post<ModuleAssessmentMentorChatResponse>(
    `/api/hatch/learn/modules/${moduleId}/module-assessment/mentor-chat`,
    { session_id: sessionId, question },
  );
}

/** In-lesson Tutor Q&A for a read block (distinct from post-call Mentor). */
export interface ReadBlockTutorChatResponse {
  answer: string;
  /** "static" = screen content; "generated" = fresh, scope-guarded */
  answer_source?: 'static' | 'generated';
  request_type?: string | null;
  coverage?: string | null;
}

/**
 * Flow screens for long reads use `${uuid}__part_N`. The tutor API needs the
 * parent content-block UUID only.
 */
function resolveTutorChatBlockId(blockId: string): string {
  const sep = '__part_';
  const idx = blockId.lastIndexOf(sep);
  if (idx <= 0) return blockId;
  const parentId = blockId.slice(0, idx);
  const partIndex = Number(blockId.slice(idx + sep.length));
  if (!parentId || !Number.isFinite(partIndex) || partIndex < 0) return blockId;
  return parentId;
}

export async function readBlockTutorChat(
  moduleId: string,
  blockId: string,
  question: string,
  recentCoachLines: string[] = [],
  priorChat: Array<{ role: 'user' | 'tutor'; text: string }> = [],
  screen?: { title?: string; text?: string },
) {
  return api.post<ReadBlockTutorChatResponse>(
    `/api/hatch/learn/modules/${moduleId}/read-block/tutor-chat`,
    {
      block_id: resolveTutorChatBlockId(blockId),
      question,
      recent_coach_lines: recentCoachLines.filter((l) => l.trim()).slice(0, 8),
      prior_chat: priorChat
        .filter((t) => t.text.trim())
        .slice(-12)
        .map((t) => ({ role: t.role, text: t.text.trim().slice(0, 500) })),
      ...(screen?.title?.trim() ? { screen_title: screen.title.trim().slice(0, 240) } : {}),
      ...(screen?.text?.trim() ? { screen_text: screen.text.trim().slice(0, 4000) } : {}),
    },
  );
}