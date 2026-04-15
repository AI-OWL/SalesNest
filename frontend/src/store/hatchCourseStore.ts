/**
 * Hatch Course Store
 *
 * Manages state for course creation, module CRUD, wizard progress,
 * content generation, and AI editing. Follows Zustand patterns from
 * existing stores (hatchAdminStore).
 */

import { create } from 'zustand';
import { api, authSSE } from '@/lib/api/authFetch';

// Generation counter to prevent stale SSE stream callbacks from clobbering state
let editStreamGeneration = 0;

// Guard to prevent approveAndCreate from running concurrently
let approveAndCreateInFlight = false;

// ============================================================
// Types
// ============================================================

/** All block types returned by the course/module API (legacy + new). */
export type ContentBlockType =
  | 'reading'
  | 'inline_quiz'
  | 'inline_call'
  | 'arena_call'
  | 'intro'
  | 'read'
  | 'key_takeaway'
  | 'game_plan'
  | 'quiz'
  | 'quick_answer'
  | 'interactive_call'
  | 'flashcard'
  | 'icp_profile_highlight'
  | 'signal_match'
  | 'phrase_picker'
  | 'reflection'
  | 'debrief'
  | 'module_intro'
  | 'concept'
  | 'checkpoint'
  | 'good_bad'
  | 'roleplay'
  | 'activity_personality_jukebox'
  | 'activity_iceberg_dig'
  | 'activity_push_or_pause'
  | 'activity_wire_tap'
  | 'activity_dressing_room'
  | 'read_personality_types'
  | 'note_icp_verify'
  | 'note_personality_adapt';

export interface CourseSummary {
  id: string;
  title: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ContentBlock {
  id: string;
  module_id: string;
  block_type: ContentBlockType;
  order_index: number;
  content: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, any> | null;
  assessment_quiz_config: Record<string, any> | null;
  status: string;
  content_blocks: ContentBlock[];
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  status: string;
  version: number;
  created_by: string;
  published_at: string | null;
  modules: Module[];
  created_at: string;
  updated_at: string;
}

export interface WizardQuestion {
  question: string;
  input_type: 'text' | 'select' | 'multiselect';
  options: string[] | null;
  is_final: boolean;
  question_number: number;
  total_expected: number;
}

export interface CourseScaffolding {
  title: string;
  description: string;
  modules: Array<{
    title: string;
    description: string;
    content_types: string[];
    has_milestone_call: boolean;
    has_assessment_quiz: boolean;
    archetype?: string | null;
  }>;
}

/** Wizard returns AI scaffolding; approve uses `get_static_scaffolding` by default — merge so preview matches creation. */
async function mergeStaticScaffoldingPreview(
  aiScaffolding: CourseScaffolding
): Promise<CourseScaffolding> {
  const res = await api.get<{ scaffolding: CourseScaffolding }>(
    '/api/hatch/courses/static-scaffolding'
  );
  if (res.error || !res.data?.scaffolding) {
    return aiScaffolding;
  }
  const live = res.data.scaffolding;
  return {
    ...live,
    title: aiScaffolding.title,
    description: aiScaffolding.description,
  };
}

export interface AiEditChange {
  action: string;
  target: string;
  details: string;
}

export interface ModuleSnapshot {
  id: string;
  module_id: string;
  version_number: number;
  trigger: string;
  label: string | null;
  module_data: Record<string, any>;
  content_blocks_data: Array<Record<string, any>>;
  created_at: string;
}

// Conversational wizard types
export type ConversationPhase = 'questioning' | 'scaffolding' | 'creating' | 'complete';

// Valid phase transitions
const VALID_PHASE_TRANSITIONS: Record<ConversationPhase, ConversationPhase[]> = {
  questioning: ['scaffolding', 'questioning'],
  scaffolding: ['creating', 'questioning', 'scaffolding'],
  creating: ['complete', 'scaffolding'],
  complete: ['questioning'],
};

export type ConversationMessageType = 'question' | 'answer' | 'thinking' | 'scaffolding' | 'progress' | 'complete';

export interface ConversationMessage {
  id: string;
  type: ConversationMessageType;
  question?: WizardQuestion;
  answer?: string;
  timestamp: number;
}

export interface CreationStep {
  label: string;
  status: 'pending' | 'in_progress' | 'completed';
}

// ============================================================
// Store
// ============================================================

interface HatchCourseState {
  // Data
  course: Course | null;
  courses: CourseSummary[];
  currentModule: Module | null;

  // Wizard state
  wizardCourseId: string | null;
  wizardQuestion: WizardQuestion | null;
  wizardAnswers: string[];
  scaffolding: CourseScaffolding | null;

  // Conversational wizard state
  conversationThread: ConversationMessage[];
  conversationPhase: ConversationPhase;
  expandedModuleIndex: number | null;
  creationSteps: CreationStep[];

  // AI edit state
  editChanges: AiEditChange[] | null;
  editMessage: string | null;
  editResponseType: 'changes' | 'clarification' | null;
  editOptions: string[] | null;
  editAllowMultiple: boolean;

  // AI edit streaming state
  editStreamPhase: 'idle' | 'thinking' | 'executing' | 'complete';
  editCurrentTool: { name: string; index: number; total: number } | null;
  editStreamChanges: AiEditChange[];

  // Snapshot state
  snapshots: ModuleSnapshot[];
  snapshotsLoading: boolean;

  // Loading states
  loading: boolean;
  coursesLoading: boolean;
  saving: boolean;
  generatingContent: boolean;
  wizardLoading: boolean;
  editingWithAi: boolean;
  publishing: boolean;
  initialized: boolean;

  // Error
  error: string | null;

  // --- Course actions ---
  fetchCourse: (courseId: string) => Promise<void>;
  fetchAllCourses: () => Promise<void>;
  fetchDraftCourse: () => Promise<void>;
  fetchActiveCourse: () => Promise<void>;
  fetchCourseWithFallback: () => Promise<void>;
  createCourse: (title?: string, description?: string) => Promise<string | null>;
  updateCourse: (courseId: string, data: { title?: string; description?: string }) => Promise<boolean>;
  publishCourse: (courseId: string) => Promise<boolean>;
  deleteCourse: (courseId: string) => Promise<boolean>;

  // --- Wizard actions ---
  startWizard: () => Promise<string | null>;
  submitWizardAnswer: (answer: string) => Promise<void>;
  forceGenerateScaffolding: () => Promise<void>;
  // Returns the approved Course on success, null on failure
  approveScaffolding: (overrides?: { title?: string; description?: string }) => Promise<Course | null>;

  // --- Module actions ---
  addModule: (courseId: string, data: { title: string; description?: string; order_index?: number }) => Promise<boolean>;
  createModuleFromDocument: (
    courseId: string,
    payload: { document_text: string; title_hint?: string; block_count?: number }
  ) => Promise<Module | null>;
  updateModule: (courseId: string, moduleId: string, data: Record<string, any>) => Promise<boolean>;
  deleteModule: (courseId: string, moduleId: string) => Promise<boolean>;
  reorderModules: (courseId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;
  fetchModule: (moduleId: string) => Promise<void>;

  // --- Content block actions ---
  addContentBlock: (moduleId: string, data: Record<string, any>) => Promise<boolean>;
  updateContentBlock: (moduleId: string, blockId: string, data: Record<string, any>) => Promise<boolean>;
  deleteContentBlock: (moduleId: string, blockId: string) => Promise<boolean>;
  reorderBlocks: (moduleId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;

  // --- AI actions ---
  /**
   * Regenerates AI content for one module (never the whole course).
   * Pass blockId to regenerate only that block; omit for the full module.
   */
  generateContent: (courseId: string, moduleId: string, blockId?: string) => Promise<boolean>;
  editWithAi: (courseId: string, instruction: string) => Promise<boolean>;
  editWithAiStream: (courseId: string, instruction: string) => Promise<boolean>;

  // --- Snapshot actions ---
  fetchSnapshots: (courseId: string, moduleId: string) => Promise<void>;
  createSnapshot: (courseId: string, moduleId: string, label?: string) => Promise<boolean>;
  restoreSnapshot: (courseId: string, moduleId: string, snapshotId: string) => Promise<boolean>;

  // --- Conversational wizard actions ---
  addThreadMessage: (message: Omit<ConversationMessage, 'id' | 'timestamp'>) => void;
  setConversationPhase: (phase: ConversationPhase) => void;
  setExpandedModuleIndex: (index: number | null) => void;
  updateScaffoldingModule: (
    moduleIndex: number,
    updates: Partial<CourseScaffolding['modules'][number]>
  ) => void;
  setCreationSteps: (steps: CreationStep[]) => void;
  updateCreationStep: (index: number, status: CreationStep['status']) => void;
  approveAndCreate: (overrides?: { title?: string; description?: string }) => Promise<boolean>;

  // --- Utility ---
  clearError: () => void;
  reset: () => void;
}

export const useHatchCourseStore = create<HatchCourseState>((set, get) => ({
  // Initial state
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
  wizardLoading: false,
  editingWithAi: false,
  publishing: false,
  initialized: false,
  error: null,

  // --- Course actions ---

  fetchCourseWithFallback: async () => {
    const { initialized, loading } = get();
    if (initialized || loading) return;
    set({ loading: true, error: null });
    try {
      const [draftResult, activeResult] = await Promise.all([
        api.get<Course>('/api/hatch/courses/draft'),
        api.get<Course>('/api/hatch/courses/active'),
      ]);
      const course = draftResult.status !== 404 && draftResult.data
        ? draftResult.data
        : activeResult.status !== 404 && activeResult.data
          ? activeResult.data
          : null;
      set({ course, loading: false, initialized: true });
    } catch {
      set({ error: 'Failed to load course', loading: false, initialized: true });
    }
  },

  fetchCourse: async (courseId: string) => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>(`/api/hatch/courses/${courseId}`);
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  fetchAllCourses: async () => {
    if (get().coursesLoading) return;
    set({ coursesLoading: true });
    try {
      const result = await api.get<CourseSummary[]>('/api/hatch/courses/list');
      if (result.error) {
        set({ error: result.error, coursesLoading: false });
        return;
      }
      set({ courses: result.data || [], coursesLoading: false });
    } catch {
      set({ error: 'Failed to load courses', coursesLoading: false });
    }
  },

  fetchDraftCourse: async () => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>('/api/hatch/courses/draft');
      if (result.status === 404) {
        set({ course: null, loading: false });
        return;
      }
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  fetchActiveCourse: async () => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>('/api/hatch/courses/active');
      if (result.status === 404) {
        set({ course: null, loading: false });
        return;
      }
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  createCourse: async (title?: string, description?: string) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Course>('/api/hatch/courses/create', { title, description });
      if (result.error) {
        set({ error: result.error, saving: false });
        return null;
      }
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
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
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
      if (result.error) {
        set({ error: result.error, publishing: false });
        return false;
      }
      const { course } = get();
      if (course) {
        set({
          course: {
            ...course,
            status: 'published',
            published_at: new Date().toISOString(),
          },
          publishing: false,
        });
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
      const result = await api.delete(`/api/hatch/courses/${courseId}`);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      await get().fetchAllCourses();
      if (course?.id === courseId) {
        set({ loading: true });
        const [draftResult, activeResult] = await Promise.all([
          api.get<Course>('/api/hatch/courses/draft'),
          api.get<Course>('/api/hatch/courses/active'),
        ]);
        const nextCourse =
          draftResult.status !== 404 && draftResult.data
            ? draftResult.data
            : activeResult.status !== 404 && activeResult.data
              ? activeResult.data
              : null;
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

  // --- Wizard actions ---

  startWizard: async () => {
    set({ wizardLoading: true, error: null, wizardAnswers: [], scaffolding: null });
    try {
      const courseId = await get().createCourse();
      if (!courseId) return null;

      set({ wizardCourseId: courseId });

      const result = await api.post<any>(`/api/hatch/courses/${courseId}/wizard/next`, { answer: '' });
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return null;
      }

      if (result.data?.scaffolding) {
        const scaffolding = await mergeStaticScaffoldingPreview(result.data.scaffolding);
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

  submitWizardAnswer: async (answer: string) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return;

    set({ wizardLoading: true, error: null });
    try {
      set((state) => ({ wizardAnswers: [...state.wizardAnswers, answer] }));

      const result = await api.post<any>(
        `/api/hatch/courses/${wizardCourseId}/wizard/next`,
        { answer }
      );
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return;
      }

      if (result.data?.scaffolding) {
        const scaffolding = await mergeStaticScaffoldingPreview(result.data.scaffolding);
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
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return;
      }
      const raw = result.data?.scaffolding;
      const scaffolding = raw
        ? await mergeStaticScaffoldingPreview(raw)
        : undefined;
      set({
        scaffolding,
        wizardQuestion: null,
        wizardLoading: false,
      });
    } catch {
      set({ error: 'Failed to generate scaffolding', wizardLoading: false });
    }
  },

  // Returns the full Course object on success so approveAndCreate can use
  // it directly without reading potentially stale Zustand state.
  approveScaffolding: async (overrides) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return null;

    // Do NOT set saving: true here — it interferes with generatingContent
    // state set by approveAndCreate and causes re-renders that can interrupt the flow.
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

  // --- Module actions ---

  addModule: async (courseId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(`/api/hatch/courses/${courseId}/modules`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      if (result.data) {
        const { course } = get();
        if (course) {
          set({
            course: { ...course, modules: [...course.modules, result.data] },
            saving: false,
          });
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
        {
          document_text: payload.document_text,
          title_hint: payload.title_hint,
          block_count: payload.block_count ?? 6,
        },
        { timeoutMs: 600_000 }
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return null;
      }
      if (result.data) {
        const { course } = get();
        if (course?.id === courseId) {
          const modules = [...course.modules, result.data].sort(
            (a, b) => a.order_index - b.order_index
          );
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
        `/api/hatch/courses/${courseId}/modules/${moduleId}`,
        data
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      if (!result.data) {
        set({ saving: false });
        return false;
      }
      const updated = result.data;
      set((state) => {
        const updatedCourse = state.course
          ? {
              ...state.course,
              modules: state.course.modules.map((m) => (m.id === updated.id ? updated : m)),
            }
          : state.course;
        return {
          course: updatedCourse,
          currentModule: state.currentModule?.id === updated.id ? updated : state.currentModule,
          saving: false,
        };
      });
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
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) {
        set({
          course: { ...course, modules: course.modules.filter((m) => m.id !== moduleId) },
          saving: false,
        });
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
      const result = await api.put(`/api/hatch/courses/${courseId}/modules/reorder`, {
        modules: items,
      });
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) {
        const orderMap = new Map(items.map((i) => [i.id, i.order_index]));
        const updatedModules = course.modules.map((m) =>
          orderMap.has(m.id) ? { ...m, order_index: orderMap.get(m.id)! } : m
        );
        set({
          course: { ...course, modules: updatedModules },
          saving: false,
        });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to reorder modules', saving: false });
      return false;
    }
  },

  fetchModule: async (moduleId: string) => {
    const { course } = get();
    if (course) {
      const foundModule = course.modules.find((m) => m.id === moduleId);
      if (foundModule) {
        set({ currentModule: foundModule });
        return;
      }
    }
    set({ currentModule: null });
  },

  // --- Content block actions ---

  addContentBlock: async (moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<ContentBlock>(`/api/hatch/courses/modules/${moduleId}/blocks`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      if (result.data) {
        const { course, currentModule } = get();
        if (course) {
          const updatedModules = course.modules.map((m) =>
            m.id === moduleId
              ? { ...m, content_blocks: [...m.content_blocks, result.data!] }
              : m
          );
          const updatedCourse = { ...course, modules: updatedModules };
          const updatedCurrentModule =
            currentModule?.id === moduleId
              ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
              : currentModule;
          set({
            course: updatedCourse,
            currentModule: updatedCurrentModule,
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
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`,
        data
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      if (result.data) {
        const { course } = get();
        if (course) {
          const updatedModules = course.modules.map((m) =>
            m.id === moduleId
              ? {
                  ...m,
                  content_blocks: m.content_blocks.map((b) =>
                    b.id === blockId ? result.data! : b
                  ),
                }
              : m
          );
          set({ course: { ...course, modules: updatedModules }, saving: false });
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
      const result = await api.delete(
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course, currentModule } = get();
      if (course) {
        const updatedModules = course.modules.map((m) =>
          m.id === moduleId
            ? { ...m, content_blocks: m.content_blocks.filter((b) => b.id !== blockId) }
            : m
        );
        const updatedCourse = { ...course, modules: updatedModules };
        const updatedCurrentModule =
          currentModule?.id === moduleId
            ? updatedModules.find((m) => m.id === moduleId) ?? currentModule
            : currentModule;
        set({
          course: updatedCourse,
          currentModule: updatedCurrentModule,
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
      const result = await api.put(`/api/hatch/courses/modules/${moduleId}/blocks/reorder`, {
        blocks: items,
      });
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) {
        const orderMap = new Map(items.map((i) => [i.id, i.order_index]));
        const updatedModules = course.modules.map((m) =>
          m.id === moduleId
            ? {
                ...m,
                content_blocks: m.content_blocks.map((b) =>
                  orderMap.has(b.id) ? { ...b, order_index: orderMap.get(b.id)! } : b
                ),
              }
            : m
        );
        set({ course: { ...course, modules: updatedModules }, saving: false });
      } else {
        set({ saving: false });
      }
      return true;
    } catch {
      set({ error: 'Failed to reorder blocks', saving: false });
      return false;
    }
  },

  // --- AI actions ---

  generateContent: async (courseId, moduleId, blockId) => {
    const mid = moduleId?.trim();
    if (!mid) {
      set({ error: 'Choose a module before regenerating content.' });
      return false;
    }
    const bid = blockId?.trim();
    set({ generatingContent: true, error: null });
    try {
      const body: Record<string, string> = { module_id: mid };
      if (bid) body.block_id = bid;
      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/generate-content`,
        body
      );
      if (result.error) {
        set({ error: result.error, generatingContent: false });
        return false;
      }
      await get().fetchCourse(courseId);
      await get().fetchModule(mid);
      set({ generatingContent: false });
      return true;
    } catch {
      set({ error: 'Failed to generate content', generatingContent: false });
      return false;
    }
  },

  editWithAi: async (courseId, instruction) => {
    set({ editingWithAi: true, error: null, editChanges: null, editMessage: null, editResponseType: null, editOptions: null, editAllowMultiple: false });
    try {
      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/edit-with-ai`,
        { instruction }
      );
      if (result.error) {
        set({ error: result.error, editingWithAi: false });
        return false;
      }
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
      editingWithAi: true,
      editStreamPhase: 'thinking',
      editCurrentTool: null,
      editStreamChanges: [],
      error: null,
      editChanges: null,
      editMessage: null,
      editResponseType: null,
      editOptions: null,
      editAllowMultiple: false,
    });

    return new Promise<boolean>((resolve) => {
      let resolved = false;
      const safeResolve = (value: boolean) => {
        if (!resolved) { resolved = true; resolve(value); }
      };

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
              set({
                editStreamPhase: 'executing',
                editCurrentTool: {
                  name: event.tool_name,
                  index: event.tool_index,
                  total: event.total_tools,
                },
              });
              break;

            case 'tool_complete': {
              const change = event.change as AiEditChange;
              set((state) => {
                const newStreamChanges = [...state.editStreamChanges, change];
                let updatedModule = state.currentModule;
                let updatedCourse = state.course;

                if (event.updated_module && state.currentModule) {
                  const mod = event.updated_module as Module;
                  if (mod.id === state.currentModule.id) {
                    updatedModule = mod;
                  }
                  if (updatedCourse) {
                    updatedCourse = {
                      ...updatedCourse,
                      modules: updatedCourse.modules.map((m) =>
                        m.id === mod.id ? mod : m
                      ),
                    };
                  }
                }

                return {
                  editStreamChanges: newStreamChanges,
                  currentModule: updatedModule,
                  course: updatedCourse,
                };
              });
              break;
            }

            case 'clarification':
              set({
                editResponseType: 'clarification',
                editMessage: event.message || null,
                editOptions: event.options || null,
                editAllowMultiple: event.allow_multiple || false,
                editingWithAi: false,
                editStreamPhase: 'idle',
              });
              safeResolve(true);
              break;

            case 'complete': {
              const updatedCourse = event.updated_course as Course | undefined;
              const { currentModule } = get();
              const syncedModule =
                currentModule && updatedCourse?.modules
                  ? updatedCourse.modules.find((m) => m.id === currentModule.id) ?? currentModule
                  : currentModule;
              set({
                course: updatedCourse || get().course,
                currentModule: syncedModule,
                editChanges: event.changes || [],
                editMessage: event.message || null,
                editResponseType: 'changes',
                editingWithAi: false,
                editStreamPhase: 'complete',
              });
              safeResolve(true);
              break;
            }

            case 'error':
              set({
                error: event.message || 'AI edit failed',
                editingWithAi: false,
                editStreamPhase: 'idle',
              });
              safeResolve(false);
              break;
          }
        },
        onError: (errorMsg) => {
          if (editStreamGeneration !== gen) return;
          set({
            error: errorMsg,
            editingWithAi: false,
            editStreamPhase: 'idle',
          });
          safeResolve(false);
        },
        onComplete: () => {
          if (editStreamGeneration !== gen) return;
          if (!resolved) {
            set({ editingWithAi: false, editStreamPhase: 'idle' });
            safeResolve(false);
          }
        },
      });
    });
  },

  // --- Snapshot actions ---

  fetchSnapshots: async (courseId, moduleId) => {
    set({ snapshotsLoading: true });
    try {
      const result = await api.get<ModuleSnapshot[]>(
        `/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots`
      );
      if (result.error) {
        set({ error: result.error, snapshotsLoading: false });
        return;
      }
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
      const result = await api.post<ModuleSnapshot>(
        `/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots`,
        body
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set((state) => ({
        snapshots: [result.data!, ...state.snapshots],
        saving: false,
      }));
      return true;
    } catch {
      set({ error: 'Failed to create snapshot', saving: false });
      return false;
    }
  },

  restoreSnapshot: async (courseId, moduleId, snapshotId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(
        `/api/hatch/courses/${courseId}/modules/${moduleId}/snapshots/${snapshotId}/restore`
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ currentModule: result.data, saving: false });
      await get().fetchSnapshots(courseId, moduleId);
      return true;
    } catch {
      set({ error: 'Failed to restore snapshot', saving: false });
      return false;
    }
  },

  // --- Conversational wizard actions ---

  addThreadMessage: (message) => {
    const newMessage: ConversationMessage = {
      ...message,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };
    set((state) => ({
      conversationThread: [...state.conversationThread, newMessage],
    }));
  },

  setConversationPhase: (phase) => {
    const currentPhase = get().conversationPhase;
    const validTransitions = VALID_PHASE_TRANSITIONS[currentPhase];

    if (!validTransitions.includes(phase)) {
      console.warn(
        `Invalid phase transition: ${currentPhase} -> ${phase}. ` +
          `Valid transitions from ${currentPhase}: ${validTransitions.join(', ')}`
      );
      return;
    }

    set({ conversationPhase: phase });
  },

  setExpandedModuleIndex: (index) => set({ expandedModuleIndex: index }),

  updateScaffoldingModule: (moduleIndex, updates) => {
    const { scaffolding } = get();
    if (!scaffolding) return;

    const updatedModules = scaffolding.modules.map((mod, idx) =>
      idx === moduleIndex ? { ...mod, ...updates } : mod
    );
    set({
      scaffolding: { ...scaffolding, modules: updatedModules },
    });
  },

  setCreationSteps: (steps) => set({ creationSteps: steps }),

  updateCreationStep: (index, status) => {
    set((state) => ({
      creationSteps: state.creationSteps.map((step, idx) =>
        idx === index ? { ...step, status } : step
      ),
    }));
  },

  approveAndCreate: async (overrides) => {
    // Prevent double-invocation (e.g. button double-click or React StrictMode double-effect)
    if (approveAndCreateInFlight) {
      console.warn('[approveAndCreate] Already in flight, ignoring duplicate call');
      return false;
    }
    approveAndCreateInFlight = true;

    try {
      const { wizardCourseId, scaffolding } = get();
      console.log(
        '[approveAndCreate] START — wizardCourseId:',
        wizardCourseId,
        'scaffolding modules:',
        scaffolding?.modules?.length
      );

      if (!wizardCourseId || !scaffolding) {
        return false;
      }

      // Show single planning step immediately — approve is slow (LLM flow planning call)
      set({
        creationSteps: [{ label: 'Planning course structure...', status: 'in_progress' }],
        conversationPhase: 'creating',
        generatingContent: true,
      });

      console.log('[approveAndCreate] Calling approveScaffolding...');
      const approvedCourse = await get().approveScaffolding(overrides);
      console.log('[approveAndCreate] approvedCourse:', approvedCourse?.id, 'modules:', approvedCourse?.modules?.length);

      if (!approvedCourse) {
        console.error('[approveAndCreate] approveScaffolding returned null — aborting');
        set({
          generatingContent: false,
          conversationPhase: 'scaffolding',
        });
        return false;
      }

      if (!approvedCourse.modules || approvedCourse.modules.length === 0) {
        console.error('[approveAndCreate] approvedCourse has no modules — aborting');
        set({
          generatingContent: false,
          conversationPhase: 'scaffolding',
          error: 'Course was created but has no modules. Please try again.',
        });
        return false;
      }

      // One module in progress at a time so the UI can show pending → active → completed
      const newSteps: CreationStep[] = [
        { label: 'Course structure created', status: 'completed' },
        ...approvedCourse.modules.map((m, modIdx): CreationStep => ({
          label: m.title,
          status: modIdx === 0 ? 'in_progress' : 'pending',
        })),
      ];
      set({ creationSteps: newSteps });

      console.log(
        '[approveAndCreate] Starting content generation for',
        approvedCourse.modules.length,
        'modules — course:',
        approvedCourse.id
      );

      // Sequential generation: parallel requests hammer OpenAI + the DB and often fail (rate limits /
      // pool contention) while the UI still marked every step complete — leaving empty content_blocks.
      const PER_MODULE_TIMEOUT_MS = 900_000; // 15m; full module pass is many LLM calls
      let workingCourse: Course = approvedCourse;

      for (let i = 0; i < approvedCourse.modules.length; i++) {
        const mod = approvedCourse.modules[i];
        console.log(
          `[approveAndCreate] Generating module ${i + 1}/${approvedCourse.modules.length}: ${mod.title} (${mod.id})`
        );
        const result = await api.post<{ modules?: Module[] }>(
          `/api/hatch/courses/${approvedCourse.id}/generate-content`,
          { module_id: mod.id },
          { timeoutMs: PER_MODULE_TIMEOUT_MS }
        );

        if (result.error || !result.data?.modules?.length) {
          console.error('[approveAndCreate] Module generation failed:', result.error, result.data);
          set({
            error:
              result.error ??
              'Content generation failed for a module. Try again or generate from Course Management.',
            generatingContent: false,
            conversationPhase: 'scaffolding',
          });
          return false;
        }

        const refreshed = result.data.modules[0];
        workingCourse = {
          ...workingCourse,
          modules: workingCourse.modules.map((m) =>
            m.id === refreshed.id
              ? { ...m, ...refreshed, content_blocks: refreshed.content_blocks ?? m.content_blocks }
              : m
          ),
        };
        const nextStepIndex = i + 2;
        set((state) => {
          const len = state.creationSteps.length;
          return {
            course: workingCourse,
            creationSteps: state.creationSteps.map((step, idx) => {
              if (idx === i + 1) return { ...step, status: 'completed' as const };
              if (nextStepIndex < len && idx === nextStepIndex)
                return { ...step, status: 'in_progress' as const };
              return step;
            }),
          };
        });
        console.log(`[approveAndCreate] Module ${i + 1} done — blocks:`, refreshed.content_blocks?.length ?? 0);
      }

      console.log('[approveAndCreate] All modules done — fetching final course...');

      await get().fetchCourse(approvedCourse.id);
      set({ conversationPhase: 'complete', generatingContent: false });

      console.log('[approveAndCreate] COMPLETE');
      return true;
    } catch (err) {
      console.error('[approveAndCreate] Unexpected error:', err);
      const message =
        err instanceof Error ? err.message : 'Course creation failed unexpectedly. You can try again.';
      set({
        generatingContent: false,
        conversationPhase: 'scaffolding',
        error: message,
      });
      return false;
    } finally {
      approveAndCreateInFlight = false;
    }
  },

  // --- Utility ---
  clearError: () => set({ error: null }),
  reset: () => {
    approveAndCreateInFlight = false;
    set({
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
      wizardLoading: false,
      editingWithAi: false,
      publishing: false,
      initialized: false,
      error: null,
    });
  },
}));