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
let enhancedDashboardStartedAt = 0;
/** When the last successful enhanced (or basic) dashboard payload landed. */
let dashboardFetchedAt = 0;

/** Abandon a hung enhanced fetch so Retry / remount can start a fresh request. */
const ENHANCED_INFLIGHT_STALE_MS = 20_000;
/** Keep command-center aggregates warm across route changes / remounts. */
const DASHBOARD_CACHE_TTL_MS = 30 * 60_000;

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
  /** Dedicated to dashboard fetches — never flipped by Company Information / config. */
  dashboardLoading: boolean;
  saving: boolean;
  generatingInsights: boolean;
  generatingCurriculum: boolean;
  initialized: boolean;
  loadingCoursePreview: boolean;

  // Error state
  error: string | null;

  // Actions
  fetchDashboard: () => Promise<void>;
  fetchEnhancedDashboard: (opts?: { force?: boolean }) => Promise<void>;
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
  dashboardLoading: false,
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
      // Don't flip the shared loading flag if enhanced is already driving it.
      if (!enhancedDashboardInflight) {
        set({ loading: true, dashboardLoading: true, error: null });
      }
      try {
        const result = await getDashboard();
        if (result.error) {
          const retryable = isRetryableDashboardError(result.error, result.status);
          const enhancedBusy = Boolean(enhancedDashboardInflight);
          set({
            // Keep waiting on enhanced — don't surface basic errors mid-flight.
            error: enhancedBusy ? get().error : result.error,
            loading: enhancedBusy ? true : false,
            dashboardLoading: enhancedBusy ? true : false,
            initialized: enhancedBusy
              ? get().initialized
              : retryable
                ? get().initialized && Boolean(get().dashboard)
                : true,
          });
          return;
        }
        // Basic data is enough to paint — leave enhanced to upgrade in background.
        // Never replace a rich enhanced dashboard snapshot with the basic payload
        // (basic has no team_stats and would zero overview KPIs on revisit).
        dashboardFetchedAt = Date.now();
        const keepEnhanced = Boolean(get().enhancedDashboard);
        set({
          dashboard: keepEnhanced ? get().dashboard : result.data,
          checklist: result.data?.checklist ?? get().checklist,
          loading: false,
          dashboardLoading: false,
          initialized: true,
          error: null,
        });
      } catch {
        const enhancedBusy = Boolean(enhancedDashboardInflight);
        set({
          error: enhancedBusy ? get().error : 'Failed to load dashboard',
          loading: enhancedBusy ? true : false,
          dashboardLoading: enhancedBusy ? true : false,
          initialized: enhancedBusy ? get().initialized : Boolean(get().dashboard),
        });
      }
    })().finally(() => {
      basicDashboardInflight = null;
    });
    return basicDashboardInflight;
  },

  fetchEnhancedDashboard: async (opts?: { force?: boolean }) => {
    const force = Boolean(opts?.force);
    const existing = get().enhancedDashboard || get().dashboard;
    if (
      !force &&
      existing &&
      dashboardFetchedAt > 0 &&
      Date.now() - dashboardFetchedAt < DASHBOARD_CACHE_TTL_MS
    ) {
      return;
    }
    if (
      enhancedDashboardInflight &&
      !force &&
      Date.now() - enhancedDashboardStartedAt < ENHANCED_INFLIGHT_STALE_MS
    ) {
      return enhancedDashboardInflight;
    }
    // Stale / forced — drop the hung promise handle so a new request can start.
    enhancedDashboardInflight = null;
    enhancedDashboardStartedAt = Date.now();
    enhancedDashboardInflight = (async () => {
      // Keep showing cached dashboard while a background refresh runs.
      const hadData = Boolean(get().enhancedDashboard || get().dashboard);
      set({
        loading: !hadData,
        dashboardLoading: !hadData,
        error: null,
      });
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
            dashboardLoading: false,
            initialized: Boolean(afterBasic) || !retryable,
          });
          return;
        }
        dashboardFetchedAt = Date.now();
        set({
          enhancedDashboard: result.data,
          dashboard: result.data,
          checklist: result.data?.checklist ?? null,
          loading: false,
          dashboardLoading: false,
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
          dashboardLoading: false,
          initialized: Boolean(get().dashboard),
        });
      }
    })().finally(() => {
      enhancedDashboardInflight = null;
      enhancedDashboardStartedAt = 0;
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
      set({ error: 'Failed to load Company Information', ...(!silent && !prefetch ? { loading: false } : {}) });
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
      set({ error: 'Failed to save Company Information', saving: false });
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
    enhancedDashboardStartedAt = 0;
    dashboardFetchedAt = 0;
    set({
      companyDna: null,
      hatchConfig: null,
      checklist: null,
      dashboard: null,
      enhancedDashboard: null,
      coursePreview: null,
      loading: false,
      dashboardLoading: false,
      saving: false,
      generatingInsights: false,
      generatingCurriculum: false,
      initialized: false,
      loadingCoursePreview: false,
      error: null,
    });
  },
}));
