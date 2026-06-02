import type { QueryClient } from '@tanstack/react-query'
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery'
import {
  prefetchAnalyticsOverview,
  prefetchAnalyticsSearchableMembers,
} from '@/lib/analytics/analyticsQuery'
import { fetchHatchCoursesForLibraryWithMeta } from '@/lib/library/hatchCoursesForLibrary'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import { setCachedLibraryCourse } from '@/lib/library/courseLessonNavCache'
import { useHatchAdminStore } from '@/store/hatchAdminStore'

/** Warm library course list before navigation (sidebar hover / focus). */
export function prefetchLibraryNav(): void {
  void fetchHatchCoursesForLibraryWithMeta().catch(() => {
    /* LibraryBody surfaces errors */
  })
}

/** Warm workspace command center payload. */
export function prefetchWorkspaceNav(): void {
  const state = useHatchAdminStore.getState()
  if (!state.enhancedDashboard && !state.dashboard) {
    void state.fetchEnhancedDashboard().catch(() => {
      /* HatchDashboardContent handles errors */
    })
  }
}

export function prefetchAnalyticsNav(queryClient: QueryClient): void {
  void prefetchAnalyticsOverview(queryClient, 30).catch(() => {})
  void prefetchAnalyticsSearchableMembers(queryClient).catch(() => {})
}

export function prefetchCompanyDnaNav(queryClient: QueryClient): void {
  void queryClient
    .prefetchQuery({
      queryKey: companyDnaQueryKeys.workspace,
      queryFn: loadCompanyDnaWire,
      staleTime: companyDnaStaleMs,
    })
    .catch(() => {})
}

/** Warm a single course detail route (library grid hover). */
export function prefetchLibraryCourseNav(courseId: string): void {
  const id = courseId.trim()
  if (!id) return
  void fetchLibraryCourseById<{
    id: string
    title: string
    modules?: {
      id: string
      title: string
      status?: string
      order_index?: number
      content_blocks?: { id: string; block_type: string; order_index: number }[]
    }[]
  }>(id).then((res) => {
    if (!res.data) return
    setCachedLibraryCourse(id, {
      id: res.data.id,
      title: res.data.title,
      modules: (res.data.modules ?? []).map((m, i) => ({
        id: m.id,
        title: m.title,
        order_index: m.order_index ?? i,
        status: m.status ?? 'draft',
        content_blocks: m.content_blocks ?? [],
      })),
    })
  })
}
