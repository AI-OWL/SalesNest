/**
 * Hatch Admin Store
 *
 * Manages state for the Hatch admin setup dashboard.
 * Follows the same Zustand pattern as authStore.ts, etc.
 */

import { create } from 'zustand';
import {
  type CompanyDna,
  type CompanyDnaInput,
  type HatchConfig,
  type HatchConfigInput,
  type ChecklistData,
  type DashboardData,
  type EnhancedDashboardData,
  type CoursePreview,
  type GenerateInsightsResult,
  getCompanyDna,
  saveCompanyDna,
  generateInsights,
  getHatchConfig,
  saveHatchConfig,
  getChecklist,
  triggerCurriculumGeneration,
  getDashboard,
  getEnhancedDashboard,
  getCoursePreview,
} from '@/features/hatch-admin/api';

function isTransientAuthError(error: string | null, status?: number): boolean {
  return status === 401 || error === 'Not authenticated' || error === 'Session expired';
}

function isRetryableDashboardError(error: string | null, status?: number): boolean {
  if (isTransientAuthError(error, status)) return true;
  if (status === 0) return true;
  if (!error) return false;
  return /timed out|cancelled|network|fetch failed|failed to fetch/i.test(error);
}

let enhancedDashboardInflight: Promise<void> | null = null;
let basicDashboardInflight: Promise<void> | null = null;

interface HatchAdminState {
  // Data
  companyDna: CompanyDna | null;
  hatchConfig: HatchConfig | null;
  checklist: ChecklistData | null;
  dashboard: DashboardData | null;
  enhancedDashboard: EnhancedDashboardData | null;
  coursePreview: CoursePreview | null;

  // Loading states
  loading: boolean;
  saving: boolean;
  generatingInsights: boolean;
  generatingCurriculum: boolean;
  initialized: boolean;
  loadingCoursePreview: boolean;

  // Error state
  error: string | null;

  // Actions
  fetchDashboard: () => Promise<void>;
  fetchEnhancedDashboard: () => Promise<void>;
  fetchChecklist: () => Promise<void>;
  fetchCompanyDna: (opts?: { silent?: boolean; prefetch?: boolean }) => Promise<void>;
  fetchHatchConfig: () => Promise<void>;
  fetchCoursePreview: () => Promise<void>;

  saveCompanyDna: (data: CompanyDnaInput) => Promise<boolean>;
  saveHatchConfig: (data: HatchConfigInput) => Promise<boolean>;

  generateInsights: () => Promise<GenerateInsightsResult | null>;
  generateCurriculum: () => Promise<boolean>;

  clearError: () => void;
  reset: () => void;
}

export const useHatchAdminStore = create<HatchAdminState>((set, get) => ({
  // Initial state
  companyDna: null,
  hatchConfig: null,
  checklist: null,
  dashboard: null,
  enhancedDashboard: null,
  coursePreview: null,
  loading: false,
  saving: false,
  generatingInsights: false,
  generatingCurriculum: false,
  initialized: false,
  loadingCoursePreview: false,
  error: null,

  // --- Fetch Actions ---

  fetchDashboard: async () => {
    if (basicDashboardInflight) return basicDashboardInflight;
    basicDashboardInflight = (async () => {
      set({ loading: true, error: null });
      try {
        const result = await getDashboard();
        if (result.error) {
          const retryable = isRetryableDashboardError(result.error, result.status);
          set({
            error: result.error,
            loading: false,
            initialized: retryable ? get().initialized && Boolean(get().dashboard) : true,
          });
          return;
        }
        set({
          dashboard: result.data,
          checklist: result.data?.checklist ?? null,
          loading: false,
          initialized: true,
          error: null,
        });
      } catch {
        set({
          error: 'Failed to load dashboard',
          loading: false,
          initialized: Boolean(get().dashboard),
        });
      }
    })().finally(() => {
      basicDashboardInflight = null;
    });
    return basicDashboardInflight;
  },

  fetchEnhancedDashboard: async () => {
    if (enhancedDashboardInflight) return enhancedDashboardInflight;
    enhancedDashboardInflight = (async () => {
      set({ loading: true, error: null });
      try {
        const result = await getEnhancedDashboard();
        if (result.error) {
          const retryable = isRetryableDashboardError(result.error, result.status);
          const hasBasic = Boolean(get().dashboard);
          if (!hasBasic) {
            await get().fetchDashboard();
          }
          const afterBasic = get().dashboard;
          set({
            error: afterBasic ? null : result.error,
            loading: false,
            initialized: Boolean(afterBasic) || !retryable,
          });
          return;
        }
        set({
          enhancedDashboard: result.data,
          dashboard: result.data,
          checklist: result.data?.checklist ?? null,
          loading: false,
          initialized: true,
          error: null,
        });
      } catch {
        if (!get().dashboard) {
          await get().fetchDashboard();
        }
        set({
          error: get().dashboard ? null : 'Failed to load dashboard',
          loading: false,
          initialized: Boolean(get().dashboard),
        });
      }
    })().finally(() => {
      enhancedDashboardInflight = null;
    });
    return enhancedDashboardInflight;
  },

  fetchCoursePreview: async () => {
    if (get().loadingCoursePreview) return;
    set({ loadingCoursePreview: true });
    try {
      const result = await getCoursePreview();
      if (result.status === 404) {
        set({ coursePreview: null, loadingCoursePreview: false });
        return;
      }
      if (result.error) {
        set({ loadingCoursePreview: false });
        return;
      }
      set({ coursePreview: result.data, loadingCoursePreview: false });
    } catch {
      set({ loadingCoursePreview: false });
    }
  },

  fetchChecklist: async () => {
    try {
      const result = await getChecklist();
      if (result.data) {
        set({ checklist: result.data });
      }
    } catch (err) {
      console.error('Failed to fetch checklist:', err);
    }
  },

  fetchCompanyDna: async (opts?: { silent?: boolean; prefetch?: boolean }) => {
    const prefetch = Boolean(opts?.prefetch);
    const silent = Boolean(opts?.silent && get().companyDna != null);
    if (!silent && !prefetch) set({ loading: true, error: null });
    try {
      const result = await getCompanyDna();
      if (result.status === 404) {
        set({ companyDna: null, ...(!silent && !prefetch ? { loading: false } : {}) });
        return;
      }
      if (result.error) {
        set({ error: result.error, ...(!silent && !prefetch ? { loading: false } : {}) });
        return;
      }
      set({ companyDna: result.data, ...(!silent && !prefetch ? { loading: false } : {}) });
    } catch {
      set({ error: 'Failed to load Company DNA', ...(!silent && !prefetch ? { loading: false } : {}) });
    }
  },

  fetchHatchConfig: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getHatchConfig();
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ hatchConfig: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load config', loading: false });
    }
  },

  // --- Save Actions ---

  saveCompanyDna: async (data: CompanyDnaInput) => {
    set({ saving: true, error: null });
    try {
      const result = await saveCompanyDna(data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ companyDna: result.data, saving: false });
      get().fetchChecklist();
      return true;
    } catch {
      set({ error: 'Failed to save Company DNA', saving: false });
      return false;
    }
  },

  saveHatchConfig: async (data: HatchConfigInput) => {
    set({ saving: true, error: null });
    try {
      const result = await saveHatchConfig(data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ hatchConfig: result.data, saving: false });
      get().fetchChecklist();
      return true;
    } catch {
      set({ error: 'Failed to save config', saving: false });
      return false;
    }
  },

  // --- AI Actions ---

  generateInsights: async () => {
    set({ generatingInsights: true, error: null });
    try {
      const result = await generateInsights();
      if (result.error) {
        set({ error: result.error, generatingInsights: false });
        return null;
      }
      await get().fetchCompanyDna({ silent: true });
      set({ generatingInsights: false });
      return result.data;
    } catch {
      set({ error: 'Failed to generate insights', generatingInsights: false });
      return null;
    }
  },

  generateCurriculum: async () => {
    set({ generatingCurriculum: true, error: null });
    try {
      const result = await triggerCurriculumGeneration();
      if (result.error) {
        set({ error: result.error, generatingCurriculum: false });
        return false;
      }
      set({ generatingCurriculum: false });
      get().fetchChecklist();
      get().fetchHatchConfig();
      return true;
    } catch {
      set({ error: 'Failed to generate curriculum', generatingCurriculum: false });
      return false;
    }
  },

  clearError: () => set({ error: null }),

  reset: () => {
    enhancedDashboardInflight = null;
    basicDashboardInflight = null;
    set({
      companyDna: null,
      hatchConfig: null,
      checklist: null,
      dashboard: null,
      enhancedDashboard: null,
      coursePreview: null,
      loading: false,
      saving: false,
      generatingInsights: false,
      generatingCurriculum: false,
      initialized: false,
      loadingCoursePreview: false,
      error: null,
    });
  },
}));
