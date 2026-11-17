/**
 * Hatch Course Rooms Store
 *
 * Zustand store that bridges backend enrollment/module APIs
 * with the frontend CourseRoomsOverview and ModuleRoom components.
 *
 * Uses the adapter layer to transform backend shapes into
 * the Course / Module / Block types that Nandini's components expect.
 */

import { create } from 'zustand';
import { api } from '@/lib/api/authFetch';
import {
  adaptEnrollmentToCourse,
  adaptModuleDetail,
} from '@/features/hatch-course-rooms/adapter';
import {
  hydrateFromBackend,
  setBlockCompleted,
} from '@/features/hatch-course-rooms/progressStorage';
import type { Course, Module } from '@/features/hatch-course-rooms/types';
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation';

// ---------------------------------------------------------------------------
// Backend response types (just what we need for the API calls)
// ---------------------------------------------------------------------------

interface BackendEnrollment {
  id: string;
  course_id: string;
  course_title: string;
  course_description: string | null;
  modules: Array<{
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
  }>;
}

interface BackendModuleDetail {
  id: string;
  title: string;
  description: string | null;
  order_index?: number;
  content_blocks: Array<{
    id: string;
    block_type: string;
    order_index: number;
    title: string | null;
    content: Record<string, unknown> | null;
    is_completed: boolean;
  }>;
  progress_status: string;
  blocks_completed: string[];
  block_flow?: string[] | null;
  archetype?: string | null;
  end_of_module_practice?: Record<string, unknown> | null;
  module_practice_progress?: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// Store interface
// ---------------------------------------------------------------------------

interface HatchCourseRoomsState {
  // Data
  course: Course | null;
  currentModule: Module | null;
  enrollmentId: string | null;

  // UI state
  loading: boolean;
  moduleLoading: boolean;
  error: string | null;
  initialized: boolean;
  justCompletedModuleId: string | null;

  // Actions
  fetchCourse: (options?: {
    courseId?: string | null;
    enrollmentId?: string | null;
  }) => Promise<void>;
  fetchModule: (moduleId: string) => Promise<void>;
  completeBlock: (blockId: string) => Promise<boolean>;
  completeModule: (
    moduleId: string
  ) => Promise<
    | {
        ok: true;
        nextModuleId: string | null;
        courseCompleted: boolean;
        xpAwarded: number;
        achievementsUnlocked: string[];
      }
    | { ok: false; error: string; status?: number }
  >;
  setJustCompletedModuleId: (moduleId: string | null) => void;
  reset: () => void;
}

export const useHatchCourseRoomsStore = create<HatchCourseRoomsState>(
  (set, get) => ({
    // Initial state
    course: null,
    currentModule: null,
    enrollmentId: null,
    loading: false,
    moduleLoading: false,
    error: null,
    initialized: false,
    justCompletedModuleId: null,

    fetchCourse: async (options) => {
      const { initialized, loading, course, enrollmentId } = get();
      const courseId = options?.courseId?.trim() || null;
      const targetEnrollmentId = options?.enrollmentId?.trim() || null;
      if (loading) return;
      // Skip only when we already have the requested (or unscoped primary) enrollment.
      const alreadyHaveCourse = Boolean(courseId) && course?.id === courseId;
      const alreadyHaveEnrollment =
        Boolean(targetEnrollmentId) && enrollmentId === targetEnrollmentId;
      const unscopedPrimaryLoaded =
        !courseId && !targetEnrollmentId && initialized && course != null;
      if (alreadyHaveCourse || alreadyHaveEnrollment || unscopedPrimaryLoaded) {
        return;
      }
      if (initialized && !courseId && !targetEnrollmentId) return;
      set({ loading: true, error: null });
      try {
        const params = new URLSearchParams();
        if (targetEnrollmentId) params.set('enrollment_id', targetEnrollmentId);
        if (courseId) params.set('course_id', courseId);
        const q = params.toString() ? `?${params.toString()}` : '';
        const result = await api.get<BackendEnrollment>(
          `/api/hatch/learn/enrollment${q}`,
        );
        if (result.error) {
          set({
            error: result.status === 404 ? null : result.error,
            loading: false,
            initialized: true,
          });
          return;
        }
        if (!result.data) {
          set({ loading: false, initialized: true });
          return;
        }
        const course = adaptEnrollmentToCourse(result.data);
        set({
          course,
          enrollmentId: result.data.id,
          loading: false,
          initialized: true,
        });
      } catch {
        set({
          error: 'Failed to load course',
          loading: false,
          initialized: true,
        });
      }
    },

    fetchModule: async (moduleId: string) => {
      set({ moduleLoading: true, error: null });
      try {
        // Start the module (marks in-progress; auto-enrolls org members for library preview)
        let result = await api.post<BackendModuleDetail>(
          `/api/hatch/learn/modules/${moduleId}/start`
        );
        if (result.error && result.status === 404) {
          result = await api.get<BackendModuleDetail>(
            `/api/hatch/learn/modules/${moduleId}`
          );
        }
        if (result.error) {
          set({
            error: result.error,
            moduleLoading: false,
            ...(result.status === 403 ? { currentModule: null } : {}),
          });
          return;
        }
        if (!result.data) {
          set({ error: 'Module not found', moduleLoading: false });
          return;
        }
        const { course } = get();
        const totalModules = course?.modules.length ?? 1;
        const adapted = adaptModuleDetail(
          { ...result.data, order_index: result.data.order_index ?? 0 },
          totalModules,
        );

        // Hydrate localStorage from backend progress (additive merge)
        if (course) {
          const completedIds = result.data.blocks_completed ?? [];
          hydrateFromBackend(course.id, moduleId, completedIds);
        }

        // Update the course's module entry with the full blocks data.
        // Do not invent a one-module course when enrollment hasn't loaded yet —
        // that makes the footer claim "Finish course" while completion can still
        // resolve a next module from enrollment.
        if (course) {
          const inList = course.modules.some((m) => m.id === moduleId);
          const updatedModules = inList
            ? course.modules.map((m) => (m.id === moduleId ? adapted : m))
            : [...course.modules, adapted];
          set({
            course: { ...course, modules: updatedModules },
            currentModule: adapted,
            moduleLoading: false,
          });
        } else {
          set({
            currentModule: adapted,
            moduleLoading: false,
          });
        }
      } catch {
        set({ error: 'Failed to load module', moduleLoading: false });
      }
    },

    completeBlock: async (blockId: string) => {
      const { course, currentModule } = get();
      if (!course || !currentModule) return false;

      const prevCompleted = [...(currentModule.blocksCompleted ?? [])];
      setBlockCompleted(course.id, currentModule.id, blockId, true);

      const completed = new Set(prevCompleted);
      completed.add(blockId);
      const blocksCompleted = [...completed];

      set({
        currentModule: {
          ...currentModule,
          blocksCompleted,
        },
        course: {
          ...course,
          modules: course.modules.map((m) =>
            m.id === currentModule.id ? { ...m, blocksCompleted } : m,
          ),
        },
      });

      const result = await api.post(`/api/hatch/learn/blocks/${blockId}/complete`);
      if (result.error) {
        setBlockCompleted(course.id, currentModule.id, blockId, false);
        const { course: c2, currentModule: m2 } = get();
        if (c2 && m2 && m2.id === currentModule.id) {
          set({
            currentModule: { ...m2, blocksCompleted: prevCompleted },
            course: {
              ...c2,
              modules: c2.modules.map((m) =>
                m.id === currentModule.id ? { ...m, blocksCompleted: prevCompleted } : m,
              ),
            },
          });
        }
        return false;
      }
      return true;
    },

    completeModule: async (moduleId: string) => {
      try {
        const result = await api.post<{
          next_module_id: string | null;
          is_last_module: boolean;
          course_completed: boolean;
          xp_awarded?: number;
          xp_total?: number | null;
          achievements_unlocked?: string[];
        }>(`/api/hatch/learn/modules/${moduleId}/complete`);

        if (result.error || !result.data) {
          return {
            ok: false as const,
            error: result.error ?? 'Could not complete module',
            status: result.status,
          };
        }
        const { course, currentModule } = get();
        if (course) {
          set({
            justCompletedModuleId: moduleId,
            course: {
              ...course,
              modules: course.modules.map((m) =>
                m.id === moduleId ? { ...m, progressStatus: 'completed' as const } : m,
              ),
            },
            currentModule:
              currentModule?.id === moduleId
                ? { ...currentModule, progressStatus: 'completed' as const }
                : currentModule,
          });
        } else {
          set({ justCompletedModuleId: moduleId });
        }
        // Course map caches progress for several minutes; force a refresh on home.
        dispatchHatchEnrollmentsChanged();
        const xpAwarded = Math.max(0, Number(result.data.xp_awarded) || 0);
        const achievementsUnlocked = Array.isArray(result.data.achievements_unlocked)
          ? result.data.achievements_unlocked.map(String)
          : [];
        try {
          const { useGamificationStore } = await import('@/store/gamificationStore');
          const g = useGamificationStore.getState();
          await g.refresh();
          if (xpAwarded > 0) {
            g.addXPNotification(xpAwarded, 'Module cleared');
          }
        } catch {
          // Portal XP refresh is best-effort; module complete already succeeded.
        }
        return {
          ok: true as const,
          nextModuleId: result.data.next_module_id ?? null,
          courseCompleted: Boolean(result.data.course_completed),
          xpAwarded,
          achievementsUnlocked,
        };
      } catch (e) {
        return {
          ok: false as const,
          error: e instanceof Error ? e.message : 'Could not complete module',
        };
      }
    },

    setJustCompletedModuleId: (moduleId) => {
      set({ justCompletedModuleId: moduleId });
    },

    reset: () =>
      set({
        course: null,
        currentModule: null,
        enrollmentId: null,
        loading: false,
        moduleLoading: false,
        error: null,
        initialized: false,
        justCompletedModuleId: null,
      }),
  })
);
