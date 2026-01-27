/**
 * Hatch Course Store
 *
 * Manages state for course creation, module CRUD, wizard progress,
 * content generation, and AI editing. Follows Zustand patterns from
 * existing stores (hatchAdminStore).
 */

import { create } from 'zustand';
import { api } from '@/lib/api/authFetch';

// ============================================================
// Types
// ============================================================

export interface ContentBlock {
  id: string;
  module_id: string;
  block_type: 'reading' | 'inline_quiz' | 'inline_call';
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
  }>;
}

export interface AiEditChange {
  action: string;
  target: string;
  details: string;
}

// ============================================================
// Store
// ============================================================

interface HatchCourseState {
  // Data
  course: Course | null;
  currentModule: Module | null;

  // Wizard state
  wizardCourseId: string | null;
  wizardQuestion: WizardQuestion | null;
  wizardAnswers: string[];
  scaffolding: CourseScaffolding | null;

  // AI edit state
  editChanges: AiEditChange[] | null;

  // Loading states
  loading: boolean;
  saving: boolean;
  generatingContent: boolean;
  wizardLoading: boolean;
  editingWithAi: boolean;
  publishing: boolean;

  // Error
  error: string | null;

  // --- Course actions ---
  fetchCourse: (courseId: string) => Promise<void>;
  fetchDraftCourse: () => Promise<void>;
  fetchActiveCourse: () => Promise<void>;
  createCourse: (title?: string, description?: string) => Promise<string | null>;
  updateCourse: (courseId: string, data: { title?: string; description?: string }) => Promise<boolean>;
  publishCourse: (courseId: string) => Promise<boolean>;

  // --- Wizard actions ---
  startWizard: () => Promise<string | null>;
  submitWizardAnswer: (answer: string) => Promise<void>;
  forceGenerateScaffolding: () => Promise<void>;
  approveScaffolding: (overrides?: { title?: string; description?: string }) => Promise<boolean>;

  // --- Module actions ---
  addModule: (courseId: string, data: { title: string; description?: string }) => Promise<boolean>;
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
  generateContent: (courseId: string, moduleId?: string) => Promise<boolean>;
  editWithAi: (courseId: string, instruction: string) => Promise<boolean>;

  // --- Utility ---
  clearError: () => void;
  reset: () => void;
}

export const useHatchCourseStore = create<HatchCourseState>((set, get) => ({
  // Initial state
  course: null,
  currentModule: null,
  wizardCourseId: null,
  wizardQuestion: null,
  wizardAnswers: [],
  scaffolding: null,
  editChanges: null,
  loading: false,
  saving: false,
  generatingContent: false,
  wizardLoading: false,
  editingWithAi: false,
  publishing: false,
  error: null,

  // --- Course actions ---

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
      await get().fetchCourse(courseId);
      set({ publishing: false });
      return true;
    } catch {
      set({ error: 'Failed to publish course', publishing: false });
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
        set({ scaffolding: result.data.scaffolding, wizardLoading: false });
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
        set({ scaffolding: result.data.scaffolding, wizardQuestion: null, wizardLoading: false });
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
      set({
        scaffolding: result.data?.scaffolding,
        wizardQuestion: null,
        wizardLoading: false,
      });
    } catch {
      set({ error: 'Failed to generate scaffolding', wizardLoading: false });
    }
  },

  approveScaffolding: async (overrides) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return false;

    set({ saving: true, error: null });
    try {
      const result = await api.post<Course>(
        `/api/hatch/courses/${wizardCourseId}/approve-scaffolding`,
        overrides || {}
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ course: result.data, saving: false });
      return true;
    } catch {
      set({ error: 'Failed to approve scaffolding', saving: false });
      return false;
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
      await get().fetchCourse(courseId);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to add module', saving: false });
      return false;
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
      set({ currentModule: result.data, saving: false });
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
      await get().fetchCourse(courseId);
      set({ saving: false });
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
      await get().fetchCourse(courseId);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to reorder modules', saving: false });
      return false;
    }
  },

  fetchModule: async (moduleId: string) => {
    const { course } = get();
    if (course) {
      const module = course.modules.find((m) => m.id === moduleId);
      if (module) {
        set({ currentModule: module });
        return;
      }
    }
    set({ currentModule: null });
  },

  // --- Content block actions ---

  addContentBlock: async (moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post(`/api/hatch/courses/modules/${moduleId}/blocks`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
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
      const result = await api.put(
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`,
        data
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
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
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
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
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to reorder blocks', saving: false });
      return false;
    }
  },

  // --- AI actions ---

  generateContent: async (courseId, moduleId) => {
    set({ generatingContent: true, error: null });
    try {
      const body: Record<string, any> = {};
      if (moduleId) body.module_id = moduleId;

      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/generate-content`,
        body
      );
      if (result.error) {
        set({ error: result.error, generatingContent: false });
        return false;
      }
      await get().fetchCourse(courseId);
      set({ generatingContent: false });
      return true;
    } catch {
      set({ error: 'Failed to generate content', generatingContent: false });
      return false;
    }
  },

  editWithAi: async (courseId, instruction) => {
    set({ editingWithAi: true, error: null, editChanges: null });
    try {
      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/edit-with-ai`,
        { instruction }
      );
      if (result.error) {
        set({ error: result.error, editingWithAi: false });
        return false;
      }
      set({
        editChanges: result.data?.changes || [],
        course: result.data?.updated_course || get().course,
        editingWithAi: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to apply AI edit', editingWithAi: false });
      return false;
    }
  },

  // --- Utility ---
  clearError: () => set({ error: null }),
  reset: () =>
    set({
      course: null,
      currentModule: null,
      wizardCourseId: null,
      wizardQuestion: null,
      wizardAnswers: [],
      scaffolding: null,
      editChanges: null,
      loading: false,
      saving: false,
      generatingContent: false,
      wizardLoading: false,
      editingWithAi: false,
      publishing: false,
      error: null,
    }),
}));
