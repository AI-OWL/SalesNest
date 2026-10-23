import type { QueryClient } from '@tanstack/react-query'
import { companyDnaWorkspaceQueryOptions } from '@/lib/companyDnaQuery'
import {
  prefetchAnalyticsOverview,
  prefetchAnalyticsSearchableMembers,
} from '@/lib/analytics/analyticsQuery'
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange'
import { fetchHatchCoursesForLibraryWithMeta } from '@/lib/library/hatchCoursesForLibrary'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import { setCachedLibraryCourse } from '@/lib/library/courseLessonNavCache'
import { getAuthToken } from '@/lib/api/authFetch'
import { useHatchAdminStore } from '@/store/hatchAdminStore'
import { useAuthStore } from '@/store/authStore'
import { warmWorkspaceSideData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData'
import { fetchRepImprovement } from '@/features/dashboard/api'

/** Warm library course list before navigation (sidebar hover / focus). */
export function prefetchLibraryNav(): void {
  void (async () => {
    await useAuthStore.getState().awaitInitialized()
    const token = await getAuthToken()
    if (!token) return
    await fetchHatchCoursesForLibraryWithMeta().catch(() => {
      /* LibraryBody surfaces errors */
    })
  })()
}

/** Warm workspace command center payload (after auth is ready). */
export function prefetchWorkspaceNav(queryClient?: QueryClient): void {
  void (async () => {
    await useAuthStore.getState().awaitInitialized();
    const token = await getAuthToken();
    if (!token) return;
    const state = useHatchAdminStore.getState();
    // Dashboard + side payloads in parallel; store/module caches skip duplicates.
    await Promise.all([
      state.fetchEnhancedDashboard().catch(() => {
        /* HatchDashboardContent handles errors */
      }),
      warmWorkspaceSideData().catch(() => {
        /* overview hook will fetch if warm fails */
      }),
      queryClient
        ? queryClient
            .prefetchQuery({
              queryKey: ['dashboard', 'rep-improvement', '90d', 'readiness', 'auto'],
              queryFn: () => fetchRepImprovement({ window: '90d', metric: 'readiness' }),
              staleTime: 15 * 60_000,
            })
            .catch(() => {
              /* OverviewHeroChart will fetch if warm fails */
            })
        : Promise.resolve(),
    ]);
  })();
}

export function prefetchAnalyticsNav(queryClient: QueryClient): void {
  void prefetchAnalyticsOverview(queryClient, DEFAULT_ANALYTICS_DATE_RANGE).catch(() => {})
  void prefetchAnalyticsSearchableMembers(queryClient).catch(() => {})
}

export function prefetchCompanyDnaNav(queryClient: QueryClient): void {
  void queryClient.prefetchQuery(companyDnaWorkspaceQueryOptions()).catch(() => {})
}

/** Warm a single course detail route (library grid hover). */
export function prefetchLibraryCourseNav(courseId: string): void {
  const id = courseId.trim()
  if (!id) return
  void fetchLibraryCourseById<{
    id: string
    title: string
    status?: string
    modules?: {
      id: string
      title: string
      status?: string
      order_index?: number
      block_flow?: string[] | null
      needs_lessons?: boolean
      module_metadata?: Record<string, unknown> | null
      content_blocks?: {
        id: string
        block_type: string
        order_index: number
        content?: unknown
      }[]
    }[]
  }>(id).then((res) => {
    if (!res.data) return
    setCachedLibraryCourse(id, {
      id: res.data.id,
      title: res.data.title,
      status: res.data.status,
      library_audience: (res.data as { library_audience?: string | null }).library_audience ?? null,
      modules: (res.data.modules ?? []).map((m, i) => ({
        id: m.id,
        title: m.title,
        order_index: m.order_index ?? i,
        status: m.status ?? 'draft',
        block_flow: Array.isArray(m.block_flow) ? m.block_flow : null,
        needs_lessons: typeof m.needs_lessons === 'boolean' ? m.needs_lessons : undefined,
        module_metadata:
          m.module_metadata && typeof m.module_metadata === 'object' ? m.module_metadata : null,
        content_blocks: m.content_blocks ?? [],
      })),
    })
  })
}
