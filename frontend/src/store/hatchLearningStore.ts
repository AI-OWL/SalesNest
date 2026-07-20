/**
 * Hatch Learning Store
 *
 * Manages state for the rep-facing Hatch learning flow.
 * Follows the same Zustand pattern as hatchAdminStore.ts.
 */

import { create } from 'zustand';
import {
  type Enrollment,
  type ModuleDetail,
  type QuizAnswer,
  type QuizResult,
  type CallStartResult,
  type CallCompleteResult,
  type ModuleCompleteResult,
  type ProgressOverview,
  type GraduateResult,
  getEnrollment,
  getModule,
  startModule as startModuleApi,
  completeBlock as completeBlockApi,
  submitInlineQuiz,
  submitAssessmentQuiz,
  startMilestoneCall,
  completeMilestoneCall,
  startInlineCall,
  completeInlineCall,
  completeModuleApi,
  getProgress,
  graduate as graduateApi,
} from '@/features/hatch-learning/api';
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation';

interface HatchLearningState {
  // Data
  enrollment: Enrollment | null;
  currentModule: ModuleDetail | null;
  progress: ProgressOverview | null;

  // UI state
  loading: boolean;
  moduleLoading: boolean;
  submitting: boolean;
  error: string | null;
  initialized: boolean;

  // Actions
  fetchEnrollment: (options?: {
    enrollmentId?: string | null;
    courseId?: string | null;
  }) => Promise<void>;
  fetchModule: (moduleId: string) => Promise<void>;
  startModule: (moduleId: string) => Promise<ModuleDetail | null>;
  completeBlock: (blockId: string) => Promise<void>;
  submitInlineQuiz: (moduleId: string, blockId: string, answers: QuizAnswer[]) => Promise<QuizResult | null>;
  submitAssessmentQuiz: (moduleId: string, answers: QuizAnswer[]) => Promise<QuizResult | null>;
  startMilestoneCall: (moduleId: string) => Promise<CallStartResult | null>;
  completeMilestoneCall: (moduleId: string, data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }) => Promise<CallCompleteResult | null>;
  startInlineCall: (moduleId: string, blockId: string) => Promise<CallStartResult | null>;
  completeInlineCall: (moduleId: string, blockId: string, data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }) => Promise<CallCompleteResult | null>;
  completeModule: (moduleId: string) => Promise<ModuleCompleteResult | null>;
  fetchProgress: (options?: {
    enrollmentId?: string | null;
    courseId?: string | null;
  }) => Promise<void>;
  graduate: () => Promise<GraduateResult | null>;
  clearError: () => void;
  reset: () => void;
}

export const useHatchLearningStore = create<HatchLearningState>((set, get) => ({
  // Initial state
  enrollment: null,
  currentModule: null,
  progress: null,
  loading: false,
  moduleLoading: false,
  submitting: false,
  error: null,
  initialized: false,

  fetchEnrollment: async (options) => {
    const { loading, enrollment } = get();
    if (loading) return;
    const courseId = options?.courseId?.trim() || null;
    const enrollmentId = options?.enrollmentId?.trim() || null;
    const already =
      (courseId && enrollment?.course_id === courseId) ||
      (enrollmentId && enrollment?.id === enrollmentId);
    if (already) return;
    set({ loading: true, error: null });
    try {
      const result = await getEnrollment({
        courseId: courseId ?? undefined,
        enrollmentId: enrollmentId ?? undefined,
      });
      if (result.error) {
        set({ error: result.status === 404 ? null : result.error, loading: false, initialized: true });
        return;
      }
      set({ enrollment: result.data, loading: false, initialized: true });
    } catch {
      set({ error: 'Failed to load enrollment', loading: false, initialized: true });
    }
  },

  fetchModule: async (moduleId: string) => {
    set({ moduleLoading: true, error: null });
    try {
      const result = await getModule(moduleId);
      if (result.error) {
        set({ error: result.error, moduleLoading: false });
        return;
      }
      set({ currentModule: result.data, moduleLoading: false });
    } catch {
      set({ error: 'Failed to load module', moduleLoading: false });
    }
  },

  startModule: async (moduleId: string) => {
    set({ moduleLoading: true, error: null });
    try {
      const result = await startModuleApi(moduleId);
      if (result.error) {
        set({ error: result.error, moduleLoading: false });
        return null;
      }
      set({ currentModule: result.data, moduleLoading: false });
      return result.data;
    } catch {
      set({ error: 'Failed to start module', moduleLoading: false });
      return null;
    }
  },

  completeBlock: async (blockId: string) => {
    try {
      const result = await completeBlockApi(blockId);
      if (result.error) return;

      // Optimistic update: mark block as completed in current module
      const { currentModule } = get();
      if (currentModule) {
        const updatedBlocks = currentModule.content_blocks.map((b) =>
          b.id === blockId ? { ...b, is_completed: true } : b
        );
        const updatedCompleted = [...currentModule.blocks_completed];
        if (!updatedCompleted.includes(blockId)) {
          updatedCompleted.push(blockId);
        }
        set({
          currentModule: {
            ...currentModule,
            content_blocks: updatedBlocks,
            blocks_completed: updatedCompleted,
          },
        });
      }
    } catch {
      console.error('Failed to complete block');
    }
  },

  submitInlineQuiz: async (moduleId: string, blockId: string, answers: QuizAnswer[]) => {
    set({ submitting: true, error: null });
    try {
      const result = await submitInlineQuiz(moduleId, blockId, answers);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      // If passed, mark block as completed optimistically
      if (result.data?.passed) {
        const { currentModule } = get();
        if (currentModule) {
          const updatedBlocks = currentModule.content_blocks.map((b) =>
            b.id === blockId ? { ...b, is_completed: true } : b
          );
          const updatedCompleted = [...currentModule.blocks_completed];
          if (!updatedCompleted.includes(blockId)) {
            updatedCompleted.push(blockId);
          }
          set({
            currentModule: {
              ...currentModule,
              content_blocks: updatedBlocks,
              blocks_completed: updatedCompleted,
            },
          });
        }
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to submit quiz', submitting: false });
      return null;
    }
  },

  submitAssessmentQuiz: async (moduleId: string, answers: QuizAnswer[]) => {
    set({ submitting: true, error: null });
    try {
      const result = await submitAssessmentQuiz(moduleId, answers);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      // Update module progress optimistically
      if (result.data) {
        const { currentModule } = get();
        if (currentModule) {
          set({
            currentModule: {
              ...currentModule,
              assessment_quiz_passed: result.data.passed,
              assessment_quiz_score: result.data.score,
              assessment_quiz_attempts: currentModule.assessment_quiz_attempts + 1,
            },
          });
        }
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to submit assessment', submitting: false });
      return null;
    }
  },

  startMilestoneCall: async (moduleId: string) => {
    set({ submitting: true, error: null });
    try {
      const result = await startMilestoneCall(moduleId);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to start milestone call', submitting: false });
      return null;
    }
  },

  completeMilestoneCall: async (moduleId, data) => {
    set({ submitting: true, error: null });
    try {
      const result = await completeMilestoneCall(moduleId, data);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      // Update module progress
      if (result.data) {
        const { currentModule } = get();
        if (currentModule) {
          set({
            currentModule: {
              ...currentModule,
              milestone_call_passed: result.data.passed,
              milestone_call_score: result.data.score,
              milestone_call_attempts: result.data.attempts,
            },
          });
        }
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to complete milestone call', submitting: false });
      return null;
    }
  },

  startInlineCall: async (moduleId: string, blockId: string) => {
    set({ submitting: true, error: null });
    try {
      const result = await startInlineCall(moduleId, blockId);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to start inline call', submitting: false });
      return null;
    }
  },

  completeInlineCall: async (moduleId, blockId, data) => {
    set({ submitting: true, error: null });
    try {
      const result = await completeInlineCall(moduleId, blockId, data);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      // Mark block completed if passed
      if (result.data?.passed) {
        const { currentModule } = get();
        if (currentModule) {
          const updatedBlocks = currentModule.content_blocks.map((b) =>
            b.id === blockId ? { ...b, is_completed: true } : b
          );
          const updatedCompleted = [...currentModule.blocks_completed];
          if (!updatedCompleted.includes(blockId)) {
            updatedCompleted.push(blockId);
          }
          set({
            currentModule: {
              ...currentModule,
              content_blocks: updatedBlocks,
              blocks_completed: updatedCompleted,
            },
          });
        }
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to complete inline call', submitting: false });
      return null;
    }
  },

  completeModule: async (moduleId: string) => {
    set({ submitting: true, error: null });
    try {
      const result = await completeModuleApi(moduleId);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ submitting: false });
      dispatchHatchEnrollmentsChanged();
      return result.data;
    } catch {
      set({ error: 'Failed to complete module', submitting: false });
      return null;
    }
  },

  fetchProgress: async (options) => {
    set({ loading: true, error: null });
    try {
      const { enrollment } = get();
      const result = await getProgress({
        enrollmentId: options?.enrollmentId ?? enrollment?.id,
        courseId: options?.courseId ?? enrollment?.course_id,
      });
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ progress: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load progress', loading: false });
    }
  },

  graduate: async () => {
    set({ submitting: true, error: null });
    try {
      const { enrollment, progress } = get();
      const result = await graduateApi({
        enrollmentId: enrollment?.id ?? progress?.enrollment_id,
        courseId: enrollment?.course_id ?? progress?.course_id,
      });
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to graduate', submitting: false });
      return null;
    }
  },

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      enrollment: null,
      currentModule: null,
      progress: null,
      loading: false,
      moduleLoading: false,
      submitting: false,
      error: null,
      initialized: false,
    }),
}));
