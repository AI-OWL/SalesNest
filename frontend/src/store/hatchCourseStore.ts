/**
 * Hatch Course Store
 *
 * Manages state for course creation, module CRUD, wizard progress,
 * content generation, and AI editing. Follows Zustand patterns from
 * existing stores (hatchAdminStore).
 *
 * Content generation now uses a background-task pattern:
 *   POST /generate-content  → returns { status: "generating" } immediately
 *   GET  /generate-content/status  → poll until { status: "complete" }
 */

import { create } from 'zustand';
import { api, authSSE } from '@/lib/api/authFetch';
import { LIBRARY_DELETE_TIMEOUT_MS } from '@/lib/library/libraryApiTimeouts';
import { hatchGenerateLog, summarizeLessonContent } from '@/lib/hatch/hatchGenerateDebug';

// Generation counter to prevent stale SSE stream callbacks from clobbering state
let editStreamGeneration = 0;

// Guard to prevent approveAndCreate from running concurrently
let approveAndCreateInFlight = false;

// ============================================================
// Types
// ============================================================

export type ContentBlockType =
  | 'reading' | 'inline_quiz' | 'inline_call' | 'arena_call'
  | 'intro' | 'read' | 'key_takeaway' | 'game_plan' | 'quiz'
  | 'quick_answer' | 'interactive_call' | 'flashcard'
  | 'icp_profile_highlight' | 'signal_match' | 'phrase_picker'
  | 'reflection' | 'debrief' | 'module_intro' | 'concept'
  | 'checkpoint' | 'good_bad' | 'roleplay'
  | 'lesson_sequence'
  | 'complete'
  | 'module_assessment' | 'module_assessment_report'
  | 'arena_intro' | 'arena_mentor' | 'situation_brief' | 'situation_brief_2'
  | 'activity_so_what' | 'activity_pitch_judge' | 'activity_signal_decoder'
  | 'activity_call_kill' | 'activity_objection_autopsy'
  | 'activity_qualification_funnel' | 'activity_linkedin_autopsy'
  | 'activity_personality_jukebox' | 'activity_iceberg_dig'
  | 'activity_push_or_pause' | 'activity_wire_tap' | 'activity_conversation_mix'
  | 'read_personality_types' | 'note_icp_verify' | 'note_personality_adapt'
  | 'read_company_who_we_are' | 'read_company_examples' | 'read_company_mission_values'
  | 'read_role_understanding' | 'read_role_examples' | 'read_role_business_impact'
  | 'read_role_performance' | 'read_role_kpi_examples'
  | 'read_icp_prospect' | 'read_icp_examples' | 'read_icp_pain' | 'read_icp_emotions'
  | 'read_icp_pain_examples' | 'read_icp_motivations' | 'read_icp_motivation_examples'
  | 'read_icp_communication'
  | 'read_icp_personality_conscientious' | 'read_icp_personality_dominant'
  | 'read_icp_personality_influencer' | 'read_icp_personality_skeptical'
  | 'read_icp_personality_steady'
  | 'read_pitch_structure' | 'read_pitch_examples' | 'read_pitch_practice_intro'
  | 'read_pitch_delivery' | 'read_pitch_delivery_examples' | 'read_pitch_delivery_practice'
  | 'read_pitch_customer_focus' | 'read_pitch_customer_examples'
  | 'read_pitch_engagement_practice'
  | (string & {})

export interface CourseSummary {
  id: string
  title: string
  status: string
  version: number
  created_at: string
  updated_at: string
  description?: string
  module_ids?: string[]
  /** Lightweight module rows from `GET /api/hatch/courses/list`. */
  modules?: { id: string; title: string }[]
  library_audience?: string | null
}

export interface ContentBlock {
  id: string; module_id: string; block_type: ContentBlockType;
  order_index: number; content: Record<string, any>;
  created_at: string; updated_at: string;
}

export type HatchModuleStatus = 'draft' | 'ready';
type HatchModuleWireStatus = HatchModuleStatus | 'published';

/** Normalize API/cache values while the published → ready data migration rolls out. */
export function normalizeHatchModuleStatus(status: unknown): HatchModuleStatus {
  const value = String(status ?? '').trim().toLowerCase();
  return value === 'ready' || value === 'published' ? 'ready' : 'draft';
}

export interface Module {
  id: string; course_id: string; title: string;
  description: string | null; order_index: number;
  is_required: boolean; has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, any> | null;
  assessment_quiz_config: Record<string, any> | null;
  /** Planned lesson types — readiness requires a content block for each. */
  block_flow?: string[] | null;
  status: HatchModuleWireStatus; content_blocks: ContentBlock[];
  created_at: string; updated_at: string;
}

export interface Course {
  id: string; organization_id: string; title: string;
  description: string | null; status: string; version: number;
  created_by: string; published_at: string | null;
  modules: Module[]; created_at: string; updated_at: string;
  library_audience?: string | null;
}

export interface WizardQuestion {
  question: string; input_type: 'text' | 'select' | 'multiselect';
  options: string[] | null; is_final: boolean;
  question_number: number; total_expected: number;
}

export interface CourseScaffolding {
  title: string; description: string;
  modules: Array<{
    title: string; description: string;
    content_types: string[]; has_milestone_call: boolean;
    has_assessment_quiz: boolean; archetype?: string | null;
  }>;
}

async function mergeStaticScaffoldingPreview(
  aiScaffolding: CourseScaffolding,
  courseId?: string | null,
): Promise<CourseScaffolding> {
  const path =
    courseId != null && courseId !== ''
      ? `/api/hatch/courses/static-scaffolding?course_id=${encodeURIComponent(courseId)}`
      : '/api/hatch/courses/static-scaffolding';
  const res = await api.get<{ scaffolding: CourseScaffolding }>(path);
  if (res.error || !res.data?.scaffolding) return aiScaffolding;
  const live = res.data.scaffolding;
  return { ...live, title: aiScaffolding.title, description: aiScaffolding.description };
}

export interface AiEditChange { action: string; target: string; details: string; }

export interface ModuleSnapshot {
  id: string; module_id: string; version_number: number;
  trigger: string; label: string | null;
  module_data: Record<string, any>;
  content_blocks_data: Array<Record<string, any>>;
  created_at: string;
}

export type ConversationPhase = 'questioning' | 'scaffolding' | 'creating' | 'complete';

const VALID_PHASE_TRANSITIONS: Record<ConversationPhase, ConversationPhase[]> = {
  questioning: ['scaffolding', 'questioning'],
  scaffolding: ['creating', 'questioning', 'scaffolding'],
  creating: ['complete', 'scaffolding'],
  complete: ['questioning'],
};

export type ConversationMessageType =
  'question' | 'answer' | 'thinking' | 'scaffolding' | 'progress' | 'complete';

export interface ConversationMessage {
  id: string; type: ConversationMessageType;
  question?: WizardQuestion; answer?: string; timestamp: number;
}

export interface CreationStep {
  label: string; status: 'pending' | 'in_progress' | 'completed';
}

// ============================================================
// Polling helper
// ============================================================

const POLL_INTERVAL_MS = 3_000;
const POLL_TIMEOUT_MS = 300_000; // 5 minutes

export interface GenerationStatus {
  status: 'generating' | 'complete';
  modules_ready: number;
  total_modules: number;
  percent: number;
}

/**
 * Poll GET …/generate-content/status until complete or timeout (3s / 5 min).
 * Optional `isDone` lets single-module callers finish when their target is ready
 * without waiting for every sibling module on the course.
 */
export async function pollUntilComplete(
  courseId: string,
  onProgress: (ready: number, total: number, percent: number) => void,
  timeoutMs = POLL_TIMEOUT_MS,
  isDone?: (status: GenerationStatus) => boolean,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    const res = await api.get<GenerationStatus>(
      `/api/hatch/courses/${courseId}/generate-content/status`
    );
    if (res.error || !res.data) continue;
    const { status, modules_ready, total_modules, percent } = res.data;
    onProgress(modules_ready, total_modules, percent);
    if (isDone ? isDone(res.data) : status === 'complete') return true;
  }
  return false; // timed out
}

// ============================================================
// Store interface
// ============================================================

interface HatchCourseState {
  course: Course | null;
  courses: CourseSummary[];
  currentModule: Module | null;

  wizardCourseId: string | null;
  wizardQuestion: WizardQuestion | null;
  wizardAnswers: string[];
  scaffolding: CourseScaffolding | null;

  conversationThread: ConversationMessage[];
  conversationPhase: ConversationPhase;
  expandedModuleIndex: number | null;
  creationSteps: CreationStep[];

  editChanges: AiEditChange[] | null;
  editMessage: string | null;
  editResponseType: 'changes' | 'clarification' | null;
  editOptions: string[] | null;
  editAllowMultiple: boolean;

  editStreamPhase: 'idle' | 'thinking' | 'executing' | 'complete';
  editCurrentTool: { name: string; index: number; total: number } | null;
  editStreamChanges: AiEditChange[];

  snapshots: ModuleSnapshot[];
  snapshotsLoading: boolean;

  loading: boolean;
  coursesLoading: boolean;
  saving: boolean;
  generatingContent: boolean;
  generationProgress: { ready: number; total: number; percent: number } | null;
  wizardLoading: boolean;
  editingWithAi: boolean;
  publishing: boolean;
  initialized: boolean;

  error: string | null;

  fetchCourse: (courseId: string) => Promise<void>;
  fetchAllCourses: () => Promise<void>;
  fetchDraftCourse: () => Promise<void>;
  fetchActiveCourse: () => Promise<void>;
  fetchCourseWithFallback: (opts?: { force?: boolean }) => Promise<void>;
  createCourse: (title?: string, description?: string) => Promise<string | null>;
  updateCourse: (courseId: string, data: { title?: string; description?: string }) => Promise<boolean>;
  publishCourse: (courseId: string) => Promise<boolean>;
  deleteCourse: (courseId: string) => Promise<boolean>;

  startWizard: () => Promise<string | null>;
  submitWizardAnswer: (answer: string) => Promise<void>;
  forceGenerateScaffolding: () => Promise<void>;
  approveScaffolding: (overrides?: { title?: string; description?: string }) => Promise<Course | null>;

  addModule: (courseId: string, data: { title: string; description?: string; order_index?: number }) => Promise<boolean>;
  createModuleFromDocument: (courseId: string, payload: { document_text: string; title_hint?: string; block_count?: number }) => Promise<Module | null>;
  updateModule: (courseId: string, moduleId: string, data: Record<string, any>) => Promise<boolean>;
  deleteModule: (courseId: string, moduleId: string) => Promise<boolean>;
  reorderModules: (courseId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;
  /** Resolves module into `currentModule`. Refetches full course from API if missing from cached `course.modules`. Returns whether the module was found. */
  fetchModule: (moduleId: string, opts?: { force?: boolean }) => Promise<boolean>;

  addContentBlock: (moduleId: string, data: Record<string, any>) => Promise<boolean>;
  updateContentBlock: (moduleId: string, blockId: string, data: Record<string, any>) => Promise<boolean>;
  deleteContentBlock: (moduleId: string, blockId: string) => Promise<boolean>;
  reorderBlocks: (moduleId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;

  generateContent: (courseId: string, moduleId: string, blockId?: string) => Promise<boolean>;
  editWithAi: (courseId: string, instruction: string) => Promise<boolean>;
  editWithAiStream: (courseId: string, instruction: string) => Promise<boolean>;

  fetchSnapshots: (courseId: string, moduleId: string) => Promise<void>;
  createSnapshot: (courseId: string, moduleId: string, label?: string) => Promise<boolean>;
  restoreSnapshot: (courseId: string, moduleId: string, snapshotId: string) => Promise<boolean>;

  addThreadMessage: (message: Omit<ConversationMessage, 'id' | 'timestamp'>) => void;
  setConversationPhase: (phase: ConversationPhase) => void;
  setExpandedModuleIndex: (index: number | null) => void;
  updateScaffoldingModule: (moduleIndex: number, updates: Partial<CourseScaffolding['modules'][number]>) => void;
  setCreationSteps: (steps: CreationStep[]) => void;
  updateCreationStep: (index: number, status: CreationStep['status']) => void;
  approveAndCreate: (overrides?: { title?: string; description?: string }) => Promise<boolean>;

  clearError: () => void;
  reset: () => void;
}

// ============================================================
// Store implementation
// ============================================================

export const useHatchCourseStore = create<HatchCourseState>((set, get) => ({
  course: null,
  courses: [],
  currentModule: null,
  wizardCourseId: null,
  wizardQuestion: null,
  wizardAnswers: [],
  scaffolding: null,
  conversationThread: [],
  conversationPhase: 'questioning',
  expandedModuleIndex: null,
  creationSteps: [],
  editChanges: null,
  editMessage: null,
  editResponseType: null,
  editOptions: null,
  editAllowMultiple: false,
  editStreamPhase: 'idle',
  editCurrentTool: null,
  editStreamChanges: [],
  snapshots: [],
  snapshotsLoading: false,
  loading: false,
  coursesLoading: false,
  saving: false,
  generatingContent: false,
  generationProgress: null,
  wizardLoading: false,
  editingWithAi: false,
  publishing: false,
  initialized: false,
  error: null,

  // ── Course ──────────────────────────────────────────────────────────────────

  fetchCourseWithFallback: async (opts) => {
    const force = opts?.force === true;
    if (get().loading) {
      await waitForHatchCourseLoading();
    }
    const { initialized } = get();
    if (!force && initialized) return;
    set({ loading: true, error: null });
    try {
      const [draftResult, activeResult] = await Promise.all([
        api.get<Course>('/api/hatch/courses/draft'),
        api.get<Course>('/api/hatch/courses/active'),
      ]);
      const course =
        draftResult.status !== 404 && draftResult.data ? draftResult.data :
        activeResult.status !== 404 && activeResult.data ? activeResult.data : null;
      set({ course, loading: false, initialized: true });
    } catch {
      set({ error: 'Failed to load course', loading: false, initialized: true });
    }
  },

  fetchCourse: async (courseId) => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>(`/api/hatch/courses/${courseId}`);
      if (result.error) {
        set({ error: result.error, course: null, loading: false, initialized: true });
        return;
      }
      set({ course: result.data, loading: false, initialized: true });
    } catch {
      set({ error: 'Failed to load course', course: null, loading: false, initialized: true });
    }
  },

  fetchAllCourses: async () => {
    if (get().coursesLoading) return;
    set({ coursesLoading: true });
    try {
      const result = await api.get<CourseSummary[]>('/api/hatch/courses/list');
      if (result.error) { set({ error: result.error, coursesLoading: false }); return; }
      set({ courses: result.data || [], coursesLoading: false });
    } catch {
      set({ error: 'Failed to load courses', coursesLoading: false });
    }
  },

  fetchDraftCourse: async () => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>('/api/hatch/courses/draft');
      if (result.status === 404) { set({ course: null, loading: false }); return; }
      if (result.error) { set({ error: result.error, loading: false }); return; }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  fetchActiveCourse: async () => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>('/api/hatch/courses/active');
      if (result.status === 404) { set({ course: null, loading: false }); return; }
      if (result.error) { set({ error: result.error, loading: false }); return; }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  createCourse: async (title?, description?) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Course>('/api/hatch/courses/create', { title, description });
      if (result.error) { set({ error: result.error, saving: false }); return null; }
      set({ course: result.data, saving: false });
      return result.data?.id ?? null;
    } catch {
      set({ error: 'Failed to create course', saving: false });
      return null;
    }
  },

  updateCourse: async (courseId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put<Course>(`/api/hatch/courses/${courseId}`, data);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      set({ course: result.data, saving: false });
      return true;
    } catch {
      set({ error: 'Failed to update course', saving: false });
      return false;
    }
  },

  publishCourse: async (courseId) => {
    set({ publishing: true, error: null });
    try {
      const result = await api.post<any>(`/api/hatch/courses/${courseId}/publish`);
      if (result.error) { set({ error: result.error, publishing: false }); return false; }
      const { course } = get();
      if (course) {
        set({ course: { ...course, status: 'published', published_at: new Date().toISOString() }, publishing: false });
      } else {
        set({ publishing: false });
      }
      await get().fetchAllCourses();
      return true;
    } catch {
      set({ error: 'Failed to publish course', publishing: false });
      return false;
    }
  },

  deleteCourse: async (courseId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.delete(`/api/library/courses/${courseId}`, {
        timeoutMs: LIBRARY_DELETE_TIMEOUT_MS,
      });
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      const { course } = get();
      await get().fetchAllCourses();
      if (course?.id === courseId) {
        set({ loading: true });
        const [draftResult, activeResult] = await Promise.all([
          api.get<Course>('/api/hatch/courses/draft'),
          api.get<Course>('/api/hatch/courses/active'),
        ]);
        const nextCourse =
          draftResult.status !== 404 && draftResult.data ? draftResult.data :
          activeResult.status !== 404 && activeResult.data ? activeResult.data : null;
        set({ course: nextCourse, loading: false, saving: false });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to delete course', saving: false, loading: false });
      return false;
    }
  },

  // ── Wizard ──────────────────────────────────────────────────────────────────

  startWizard: async () => {
    // Guard: concurrent call already in progress — don't race (StrictMode double-mount safe)
    // wizardLoading is set synchronously below, so the second StrictMode invocation
    // sees it as true and exits before creating a duplicate course.
    if (get().wizardLoading) return null;

    // Always reset stale wizard state so navigating back to the wizard starts fresh.
    // This clears any previous wizardCourseId so a new course is created each time.
    get().reset();

    set({ wizardLoading: true, error: null, wizardAnswers: [], scaffolding: null });
    try {
      const courseId = await get().createCourse();
      if (!courseId) return null;
      set({ wizardCourseId: courseId });
      const result = await api.post<any>(`/api/hatch/courses/${courseId}/wizard/next`, { answer: '' });
      if (result.error) { set({ error: result.error, wizardLoading: false }); return null; }
      if (result.data?.scaffolding) {
        const scaffolding = await mergeStaticScaffoldingPreview(
          result.data.scaffolding,
          get().wizardCourseId ?? undefined,
        );
        set({ scaffolding, wizardLoading: false });
      } else {
        set({ wizardQuestion: result.data, wizardLoading: false });
      }
      return courseId;
    } catch {
      set({ error: 'Failed to start wizard', wizardLoading: false });
      return null;
    }
  },

  submitWizardAnswer: async (answer) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return;
    set({ wizardLoading: true, error: null });
    try {
      set((state) => ({ wizardAnswers: [...state.wizardAnswers, answer] }));
      const result = await api.post<any>(
        `/api/hatch/courses/${wizardCourseId}/wizard/next`, { answer }
      );
      if (result.error) { set({ error: result.error, wizardLoading: false }); return; }
      if (result.data?.scaffolding) {
        const scaffolding = await mergeStaticScaffoldingPreview(
          result.data.scaffolding,
          get().wizardCourseId ?? undefined,
        );
        set({ scaffolding, wizardQuestion: null, wizardLoading: false });
      } else {
        set({ wizardQuestion: result.data, wizardLoading: false });
      }
    } catch {
      set({ error: 'Failed to submit answer', wizardLoading: false });
    }
  },

  forceGenerateScaffolding: async () => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return;
    set({ wizardLoading: true, error: null });
    try {
      const result = await api.post<any>(
        `/api/hatch/courses/${wizardCourseId}/wizard/generate-scaffolding`
      );
      if (result.error) { set({ error: result.error, wizardLoading: false }); return; }
      const raw = result.data?.scaffolding;
      const scaffolding = raw
        ? await mergeStaticScaffoldingPreview(raw, get().wizardCourseId ?? undefined)
        : undefined;
      set({ scaffolding, wizardQuestion: null, wizardLoading: false });
    } catch {
      set({ error: 'Failed to generate scaffolding', wizardLoading: false });
    }
  },

  approveScaffolding: async (overrides) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return null;
    set({ error: null });
    try {
      const result = await api.post<Course>(
        `/api/hatch/courses/${wizardCourseId}/approve-scaffolding`,
        overrides || {}
      );
      if (result.error || !result.data) {
        set({ error: result.error ?? 'Approve returned no data' });
        return null;
      }
      set({ course: result.data });
      return result.data;
    } catch {
      set({ error: 'Failed to approve scaffolding' });
      return null;
    }
  },

  // ── Modules ─────────────────────────────────────────────────────────────────

  addModule: async (courseId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(`/api/hatch/courses/${courseId}/modules`, data);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      if (result.data) {
        const { course } = get();
        if (course) {
          set({ course: { ...course, modules: [...course.modules, result.data] }, saving: false });
          return true;
        }
      }
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to add module', saving: false });
      return false;
    }
  },

  createModuleFromDocument: async (courseId, payload) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(
        `/api/hatch/courses/${courseId}/modules/from-document`,
        { document_text: payload.document_text, title_hint: payload.title_hint, block_count: payload.block_count ?? 8 },
        { timeoutMs: 600_000 }
      );
      if (result.error) { set({ error: result.error, saving: false }); return null; }
      if (result.data) {
        const { course } = get();
        if (course?.id === courseId) {
          const modules = [...course.modules, result.data].sort((a, b) => a.order_index - b.order_index);
          set({ course: { ...course, modules }, saving: false });
        } else {
          await get().fetchCourse(courseId);
          set({ saving: false });
        }
        return result.data;
      }
      set({ saving: false });
      return null;
    } catch {
      set({ error: 'Failed to create module from document', saving: false });
      return null;
    }
  },

  updateModule: async (courseId, moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put<Module>(
        `/api/hatch/courses/${courseId}/modules/${moduleId}`, data
      );
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      if (!result.data) { set({ saving: false }); return false; }
      const updated = result.data;
      set((state) => ({
        course: state.course
          ? { ...state.course, modules: state.course.modules.map((m) => m.id === updated.id ? updated : m) }
          : state.course,
        currentModule: state.currentModule?.id === updated.id ? updated : state.currentModule,
        saving: false,
      }));
      return true;
    } catch {
      set({ error: 'Failed to update module', saving: false });
      return false;
    }
  },

  deleteModule: async (courseId, moduleId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.delete(`/api/hatch/courses/${courseId}/modules/${moduleId}`);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      const { course } = get();
      if (course) {
        set({ course: { ...course, modules: course.modules.filter((m) => m.id !== moduleId) }, saving: false });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to delete module', saving: false });
      return false;
    }
  },

  reorderModules: async (courseId, items) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put(`/api/hatch/courses/${courseId}/modules/reorder`, { modules: items });
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      const { course } = get();
      if (course) {
        const orderMap = new Map(items.map((i) => [i.id, i.order_index]));
        const updatedModules = course.modules
          .map((m) => (orderMap.has(m.id) ? { ...m, order_index: orderMap.get(m.id)! } : m))
          .sort((a, b) => a.order_index - b.order_index);
        set({ course: { ...course, modules: updatedModules }, saving: false });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to reorder modules', saving: false });
      return false;
    }
  },

  fetchModule: async (moduleId, opts) => {
    const pick = (c: Course | null | undefined) => c?.modules?.find((m) => m.id === moduleId) ?? null;
    const force = opts?.force !== false;

    const { course } = get();
    const courseId = course?.id;
    if (!courseId) {
      set({ currentModule: null });
      return false;
    }

    const cached = pick(course);
    if (!force && cached && (cached.content_blocks?.length ?? 0) > 0) {
      set({ currentModule: cached });
      return true;
    }

    const result = await api.get<Course>(`/api/hatch/courses/${courseId}`);
    if (result.error || !result.data) {
      set({ currentModule: cached });
      return cached != null;
    }

    const fromServer = pick(result.data);
    set({ course: result.data, currentModule: fromServer });
    return fromServer != null;
  },

  // ── Content blocks ───────────────────────────────────────────────────────────

  addContentBlock: async (moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<ContentBlock>(`/api/hatch/courses/modules/${moduleId}/blocks`, data);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      if (result.data) {
        const { course, currentModule } = get();
        if (course) {
          const updatedModules = course.modules.map((m) =>
            m.id === moduleId ? { ...m, content_blocks: [...m.content_blocks, result.data!] } : m
          );
          set({
            course: { ...course, modules: updatedModules },
            currentModule: currentModule?.id === moduleId
              ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
              : currentModule,
            saving: false,
          });
          return true;
        }
      }
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to add block', saving: false });
      return false;
    }
  },

  updateContentBlock: async (moduleId, blockId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put<ContentBlock>(
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`, data
      );
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      if (result.data) {
        const { course, currentModule } = get();
        if (course) {
          const updatedModules = course.modules.map((m) =>
            m.id === moduleId
              ? { ...m, content_blocks: m.content_blocks.map((b) => b.id === blockId ? result.data! : b) }
              : m
          );
          set({
            course: { ...course, modules: updatedModules },
            currentModule: currentModule?.id === moduleId
              ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
              : currentModule,
            saving: false,
          });
          return true;
        }
      }
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to update block', saving: false });
      return false;
    }
  },

  deleteContentBlock: async (moduleId, blockId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.delete(`/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      const { course, currentModule } = get();
      if (course) {
        const updatedModules = course.modules.map((m) =>
          m.id === moduleId
            ? { ...m, content_blocks: m.content_blocks.filter((b) => b.id !== blockId) }
            : m
        );
        set({
          course: { ...course, modules: updatedModules },
          currentModule: currentModule?.id === moduleId
            ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
            : currentModule,
          saving: false,
        });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to delete block', saving: false });
      return false;
    }
  },

  reorderBlocks: async (moduleId, items) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put(`/api/hatch/courses/modules/${moduleId}/blocks/reorder`, { blocks: items });
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      const { course, currentModule } = get();
      if (course) {
        const orderMap = new Map(items.map((i) => [i.id, i.order_index]));
        const updatedModules = course.modules.map((m) =>
          m.id === moduleId
            ? { ...m, content_blocks: m.content_blocks.map((b) => orderMap.has(b.id) ? { ...b, order_index: orderMap.get(b.id)! } : b) }
            : m
        );
        set({
          course: { ...course, modules: updatedModules },
          currentModule: currentModule?.id === moduleId
            ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
            : currentModule,
          saving: false,
        });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to reorder blocks', saving: false });
      return false;
    }
  },

  // ── AI generation ────────────────────────────────────────────────────────────

  generateContent: async (courseId, moduleId, blockId?) => {
    const mid = moduleId?.trim();
    if (!mid) { set({ error: 'Choose a module before regenerating content.' }); return false; }
    const bid = blockId?.trim();
    hatchGenerateLog('store generateContent start', { courseId, moduleId: mid, blockId: bid || null });
    set({ generatingContent: true, generationProgress: null, error: null });
    try {
      const body: Record<string, string> = { module_id: mid };
      if (bid) body.block_id = bid;

      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/generate-content`, body
      );
      if (result.error) {
        console.error('[hatch-generate] store generateContent API error', result.error);
        set({ error: result.error, generatingContent: false });
        return false;
      }

      const status = result.data?.status;
      hatchGenerateLog('store generateContent response', {
        status,
        httpOk: !result.error,
        moduleCount: Array.isArray(result.data?.modules) ? result.data.modules.length : 0,
        message: result.data?.message,
      });

      const applyReturnedModules = () => {
        const mods = result.data?.modules;
        if (!Array.isArray(mods) || mods.length === 0) {
          console.warn('[hatch-generate] store: no modules on generate response');
          return;
        }
        const { course } = get();
        if (!course) {
          console.warn('[hatch-generate] store: no course in state to merge into');
          return;
        }
        const byId = new Map<string, Module>(
          (mods as Module[]).map((m) => [m.id, m]),
        );
        const updatedModules = course.modules.map((m) => byId.get(m.id) ?? m);
        const nextCurrent =
          updatedModules.find((m) => m.id === mid) ?? get().currentModule;
        const targetBlock = bid
          ? nextCurrent?.content_blocks?.find((b) => b.id === bid)
          : null;
        hatchGenerateLog('store merged returned modules', {
          currentModuleId: nextCurrent?.id,
          blockCount: nextCurrent?.content_blocks?.length ?? 0,
          targetBlock: targetBlock ? summarizeLessonContent(targetBlock.content) : null,
        });
        set({
          course: { ...course, modules: updatedModules },
          currentModule: nextCurrent,
        });
      };

      // Single block regen — returns immediately with complete data
      if (status === 'complete' || bid) {
        applyReturnedModules();
        await get().fetchCourse(courseId);
        await get().fetchModule(mid, { force: true });
        const after = get().currentModule?.content_blocks?.find((b) => !bid || b.id === bid);
        hatchGenerateLog('store after refetch', {
          moduleId: get().currentModule?.id,
          block: after ? summarizeLessonContent(after.content) : 'block-not-found',
        });
        set({ generatingContent: false, generationProgress: null });
        return true;
      }

      // Full module/course generation — poll for completion
      const total = result.data?.modules_queued ?? 0;
      set({ generationProgress: { ready: 0, total, percent: 0 } });

      const completed = await pollUntilComplete(
        courseId,
        (ready, total, percent) => {
          set({ generationProgress: { ready, total, percent } });
        },
      );

      await get().fetchCourse(courseId);
      await get().fetchModule(mid);
      set({ generatingContent: false, generationProgress: null });

      if (!completed) {
        set({ error: 'Generation is taking longer than expected. Your content may still be generating — refresh to check.' });
        return false;
      }
      return true;
    } catch {
      set({ error: 'Failed to generate content', generatingContent: false, generationProgress: null });
      return false;
    }
  },

  // ── AI editing ───────────────────────────────────────────────────────────────

  editWithAi: async (courseId, instruction) => {
    set({ editingWithAi: true, error: null, editChanges: null, editMessage: null, editResponseType: null, editOptions: null, editAllowMultiple: false });
    try {
      const result = await api.post<any>(`/api/hatch/courses/${courseId}/edit-with-ai`, { instruction });
      if (result.error) { set({ error: result.error, editingWithAi: false }); return false; }
      const updatedCourse = result.data?.updated_course || get().course;
      const { currentModule } = get();
      const updatedModule = currentModule && updatedCourse?.modules
        ? updatedCourse.modules.find((m: any) => m.id === currentModule.id) ?? currentModule
        : currentModule;
      set({
        editChanges: result.data?.changes || [],
        editMessage: result.data?.message || null,
        editResponseType: result.data?.response_type || 'changes',
        editOptions: result.data?.options || null,
        editAllowMultiple: result.data?.allow_multiple || false,
        course: updatedCourse,
        currentModule: updatedModule,
        editingWithAi: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to apply AI edit', editingWithAi: false });
      return false;
    }
  },

  editWithAiStream: async (courseId, instruction) => {
    const gen = ++editStreamGeneration;
    set({
      editingWithAi: true, editStreamPhase: 'thinking', editCurrentTool: null,
      editStreamChanges: [], error: null, editChanges: null, editMessage: null,
      editResponseType: null, editOptions: null, editAllowMultiple: false,
    });

    return new Promise<boolean>((resolve) => {
      let resolved = false;
      const safeResolve = (value: boolean) => { if (!resolved) { resolved = true; resolve(value); } };

      authSSE(`/api/hatch/courses/${courseId}/edit-with-ai/stream`, {
        method: 'POST',
        body: { instruction },
        onMessage: (raw: unknown) => {
          if (editStreamGeneration !== gen) return;
          const event = raw as Record<string, any>;
          switch (event.event_type) {
            case 'thinking':
              set({ editStreamPhase: 'thinking' });
              break;
            case 'tool_start':
              set({ editStreamPhase: 'executing', editCurrentTool: { name: event.tool_name, index: event.tool_index, total: event.total_tools } });
              break;
            case 'tool_complete': {
              const change = event.change as AiEditChange;
              set((state) => {
                const newStreamChanges = [...state.editStreamChanges, change];
                let updatedModule = state.currentModule;
                let updatedCourse = state.course;
                if (event.updated_module && state.currentModule) {
                  const mod = event.updated_module as Module;
                  if (mod.id === state.currentModule.id) updatedModule = mod;
                  if (updatedCourse) {
                    updatedCourse = { ...updatedCourse, modules: updatedCourse.modules.map((m) => m.id === mod.id ? mod : m) };
                  }
                }
                return { editStreamChanges: newStreamChanges, currentModule: updatedModule, course: updatedCourse };
              });
              break;
            }
            case 'clarification':
              set({ editResponseType: 'clarification', editMessage: event.message || null, editOptions: event.options || null, editAllowMultiple: event.allow_multiple || false, editingWithAi: false, editStreamPhase: 'idle' });
              safeResolve(true);
              break;
            case 'complete': {
              const updatedCourse = event.updated_course as Course | undefined;
              const { currentModule } = get();
              const syncedModule = currentModule && updatedCourse?.modules
                ? updatedCourse.modules.find((m) => m.id === currentModule.id) ?? currentModule
                : currentModule;
              set({ course: updatedCourse || get().course, currentModule: syncedModule, editChanges: event.changes || [], editMessage: event.message || null, editResponseType: 'changes', editingWithAi: false, editStreamPhase: 'complete' });
              safeResolve(true);
              break;
            }
            case 'error':
              set({ error: event.message || 'AI edit failed', editingWithAi: false, editStreamPhase: 'idle' });
              safeResolve(false);
              break;
          }
        },
        onError: (errorMsg) => {
          if (editStreamGeneration !== gen) return;
          set({ error: errorMsg, editingWithAi: false, editStreamPhase: 'idle' });
          safeResolve(false);
        },
        onComplete: () => {
          if (editStreamGeneration !== gen) return;
          if (!resolved) { set({ editingWithAi: false, editStreamPhase: 'idle' }); safeResolve(false); }
        },
      });
    });
  },

  // ── Snapshots ────────────────────────────────────────────────────────────────

  fetchSnapshots: async (courseId, moduleId) => {
    set({ snapshotsLoading: true });
    try {
      const result = await api.get<ModuleSnapshot[]>(`/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots`);
      if (result.error) { set({ error: result.error, snapshotsLoading: false }); return; }
      set({ snapshots: result.data || [], snapshotsLoading: false });
    } catch {
      set({ error: 'Failed to load snapshots', snapshotsLoading: false });
    }
  },

  createSnapshot: async (courseId, moduleId, label?) => {
    set({ saving: true, error: null });
    try {
      const body: Record<string, any> = {};
      if (label) body.label = label;
      const result = await api.post<ModuleSnapshot>(`/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots`, body);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      set((state) => ({ snapshots: [result.data!, ...state.snapshots], saving: false }));
      return true;
    } catch {
      set({ error: 'Failed to create snapshot', saving: false });
      return false;
    }
  },

  restoreSnapshot: async (courseId, moduleId, snapshotId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(`/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots/${snapshotId}/restore`);
      if (result.error) { set({ error: result.error, saving: false }); return false; }
      set({ currentModule: result.data, saving: false });
      await get().fetchSnapshots(courseId, moduleId);
      return true;
    } catch {
      set({ error: 'Failed to restore snapshot', saving: false });
      return false;
    }
  },

  // ── Conversational wizard ────────────────────────────────────────────────────

  addThreadMessage: (message) => {
    const newMessage: ConversationMessage = { ...message, id: crypto.randomUUID(), timestamp: Date.now() };
    set((state) => ({ conversationThread: [...state.conversationThread, newMessage] }));
  },

  setConversationPhase: (phase) => {
    const currentPhase = get().conversationPhase;
    const validTransitions = VALID_PHASE_TRANSITIONS[currentPhase];
    if (!validTransitions.includes(phase)) {
      console.warn(`Invalid phase transition: ${currentPhase} -> ${phase}`);
      return;
    }
    set({ conversationPhase: phase });
  },

  setExpandedModuleIndex: (index) => set({ expandedModuleIndex: index }),

  updateScaffoldingModule: (moduleIndex, updates) => {
    const { scaffolding } = get();
    if (!scaffolding) return;
    set({ scaffolding: { ...scaffolding, modules: scaffolding.modules.map((mod, idx) => idx === moduleIndex ? { ...mod, ...updates } : mod) } });
  },

  setCreationSteps: (steps) => set({ creationSteps: steps }),

  updateCreationStep: (index, status) => {
    set((state) => ({
      creationSteps: state.creationSteps.map((step, idx) => idx === index ? { ...step, status } : step),
    }));
  },

  approveAndCreate: async (overrides) => {
    if (approveAndCreateInFlight) {
      console.warn('[approveAndCreate] Already in flight, ignoring duplicate call');
      return false;
    }
    approveAndCreateInFlight = true;

    try {
      const { wizardCourseId, scaffolding } = get();
      if (!wizardCourseId || !scaffolding) return false;

      // Step 1 — approve scaffolding (creates module records in DB)
      set({
        creationSteps: [{ label: 'Planning course structure...', status: 'in_progress' }],
        conversationPhase: 'creating',
        generatingContent: true,
        generationProgress: null,
      });

      const approvedCourse = await get().approveScaffolding(overrides);
      if (!approvedCourse) {
        set({ generatingContent: false, conversationPhase: 'scaffolding' });
        return false;
      }
      if (!approvedCourse.modules || approvedCourse.modules.length === 0) {
        set({ generatingContent: false, conversationPhase: 'scaffolding', error: 'Course was created but has no modules. Please try again.' });
        return false;
      }

      // Step 2 — kick off background generation for the full course
      const moduleCount = approvedCourse.modules.length;
      set({
        creationSteps: [
          { label: 'Course structure created', status: 'completed' },
          { label: `Generating content for ${moduleCount} modules...`, status: 'in_progress' },
        ],
        generationProgress: { ready: 0, total: moduleCount, percent: 0 },
      });

      const genResult = await api.post<any>(
        `/api/hatch/courses/${approvedCourse.id}/generate-content`,
        {} // no module_id — generate all
      );

      if (genResult.error) {
        set({
          error: genResult.error ?? 'Content generation failed. Try regenerating from Course Management.',
          generatingContent: false,
          conversationPhase: 'scaffolding',
        });
        return false;
      }

      // Step 3 — poll for completion, updating progress bar
      const completed = await pollUntilComplete(
        approvedCourse.id,
        (ready, total, percent) => {
          set({
            generationProgress: { ready, total, percent },
            creationSteps: [
              { label: 'Course structure created', status: 'completed' },
              {
                label: `Generating content... ${ready}/${total} modules ready`,
                status: ready >= total ? 'completed' : 'in_progress',
              },
            ],
          });
        },
      );

      // Step 4 — fetch final course and mark complete
      await get().fetchCourse(approvedCourse.id);

      if (!completed) {
        set({
          conversationPhase: 'complete',
          generatingContent: false,
          generationProgress: null,
          creationSteps: [
            { label: 'Course structure created', status: 'completed' },
            { label: 'Content generation running in background — refresh to see results', status: 'in_progress' },
          ],
          error: 'Generation is taking longer than expected. Your course was created — refresh the page in a minute to see the content.',
        });
        return true;
      }

      set({
        conversationPhase: 'complete',
        generatingContent: false,
        generationProgress: null,
        creationSteps: [
          { label: 'Course structure created', status: 'completed' },
          { label: `${moduleCount} modules generated`, status: 'completed' },
        ],
      });

      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Course creation failed unexpectedly.';
      set({ generatingContent: false, conversationPhase: 'scaffolding', error: message, generationProgress: null });
      return false;
    } finally {
      approveAndCreateInFlight = false;
    }
  },

  // ── Utility ──────────────────────────────────────────────────────────────────

  clearError: () => set({ error: null }),

  reset: () => {
    approveAndCreateInFlight = false;
    set({
      course: null, courses: [], currentModule: null,
      wizardCourseId: null, wizardQuestion: null, wizardAnswers: [], scaffolding: null,
      conversationThread: [], conversationPhase: 'questioning',
      expandedModuleIndex: null, creationSteps: [],
      editChanges: null, editMessage: null, editResponseType: null,
      editOptions: null, editAllowMultiple: false,
      editStreamPhase: 'idle', editCurrentTool: null, editStreamChanges: [],
      snapshots: [], snapshotsLoading: false,
      loading: false, coursesLoading: false, saving: false,
      generatingContent: false, generationProgress: null,
      wizardLoading: false, editingWithAi: false, publishing: false,
      initialized: false, error: null,
    });
  },
}));

/** Wait until an in-flight Hatch course fetch finishes (avoids stuck loaders on nested routes). */
export function waitForHatchCourseLoading(maxMs = 30_000): Promise<void> {
  if (!useHatchCourseStore.getState().loading) return Promise.resolve();

  return new Promise((resolve) => {
    const start = Date.now();
    const unsub = useHatchCourseStore.subscribe((state, prev) => {
      if (!state.loading && prev.loading) {
        unsub();
        resolve();
        return;
      }
      if (Date.now() - start > maxMs) {
        unsub();
        resolve();
      }
    });
    if (!useHatchCourseStore.getState().loading) {
      unsub();
      resolve();
    }
  });
}