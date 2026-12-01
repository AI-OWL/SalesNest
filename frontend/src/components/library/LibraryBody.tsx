'use client'

import { useMemo, useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { LibraryCourse, TrainingModule, LearningTrack } from '@/types/module'
import { PageHeader } from '@/components/ui/PageHeader'
import { LibraryTabs, type LibraryMainTab } from '@/components/library/LibraryTabs'
import { LibraryStatsStrip } from '@/components/library/LibraryStatsStrip'
import { LibraryCoursesSection } from '@/components/library/LibraryCoursesSection'
import { ensureNewHireProgram } from '@/lib/library/ensureNewHireProgram'
import {
  fetchHatchCoursesForLibraryWithMeta,
  filterCatalogLibraryCourses,
  peekLibraryCoursesListCache,
} from '@/lib/library/hatchCoursesForLibrary'
import { hasResumableLibraryChatDraft } from '@/lib/library/libraryChatCreateDraft'
import { useResumeLibraryCourseJob } from '@/lib/library/useResumeLibraryCourseJob'
import { useAuthStore } from '@/store/authStore'
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'

type LibraryBodyProps = {
  initialModules: TrainingModule[]
  initialTracks: LearningTrack[]
  initialCourses: LibraryCourse[]
  /** Nested under owner training hub — hide duplicate library page header. */
  embedded?: boolean
}

function tabFromSearchParams(sp: { get: (key: string) => string | null }): LibraryMainTab {
  const tab = sp.get('tab')
  if (tab === 'live') return 'live'
  if (tab === 'drafts' || sp.get('status') === 'drafts') return 'drafts'
  if (tab === 'archived') return 'archived'
  if (tab === 'courses') return 'courses'
  return 'courses'
}

export function LibraryBody({ initialModules, initialCourses, embedded = false }: LibraryBodyProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const authInitialized = useAuthStore((s) => s.initialized)
  const userId = useAuthStore((s) => s.user?.id)
  const [modules, setModules] = useState<TrainingModule[]>(initialModules)
  const cachedList = peekLibraryCoursesListCache({ allowStale: true })
  const [courses, setCourses] = useState<LibraryCourse[]>(
    () => cachedList?.courses ?? initialCourses,
  )
  // Never flash the morph loader when we already painted a cached list.
  const [coursesLoading, setCoursesLoading] = useState(
    () => !(cachedList?.courses && cachedList.courses.length > 0),
  )
  const [coursesLoadError, setCoursesLoadError] = useState<string | null>(null)
  const coursesLoadedOnce = useRef(Boolean(cachedList?.courses?.length))
  const newHireEnsureAttempted = useRef(false)
  const [resumeCoachVisible, setResumeCoachVisible] = useState(false)
  const [activeTab, setActiveTab] = useState<LibraryMainTab>('courses')

  const catalogCourseCount = useMemo(() => filterCatalogLibraryCourses(courses).length, [courses])
  const publishedCourseCount = useMemo(() => courses.filter((c) => c.status === 'published').length, [courses])
  const draftCourseCount = useMemo(() => courses.filter((c) => c.status === 'draft').length, [courses])
  const archivedCourseCount = useMemo(() => courses.filter((c) => c.status === 'archived').length, [courses])

  const tabCounts = useMemo(
    () => ({
      courses: catalogCourseCount,
      live: publishedCourseCount,
      drafts: draftCourseCount,
      archived: archivedCourseCount,
    }),
    [catalogCourseCount, publishedCourseCount, draftCourseCount, archivedCourseCount],
  )

  useEffect(() => {
    const sync = () => setResumeCoachVisible(hasResumableLibraryChatDraft())
    sync()
    window.addEventListener('focus', sync)
    window.addEventListener('library-chat-draft-changed', sync)
    return () => {
      window.removeEventListener('focus', sync)
      window.removeEventListener('library-chat-draft-changed', sync)
    }
  }, [])

  useEffect(() => {
    setActiveTab(tabFromSearchParams(searchParams))
  }, [searchParams])

  const refreshModulesFromApi = useCallback(async () => {
    const res = await fetch('/api/modules', { credentials: 'include' })
    if (res.ok) setModules((await res.json()) as TrainingModule[])
  }, [])

  const refreshCoursesFromApi = useCallback(async (opts?: { skipEnsure?: boolean; force?: boolean }) => {
    const warm = peekLibraryCoursesListCache({ allowStale: true })
    const hasPaint = Boolean(warm?.courses?.length) || coursesLoadedOnce.current
    // Soft revisit: keep the grid visible; only show the loader on a true cold start.
    if (!hasPaint) setCoursesLoading(true)
    try {
      const force = opts?.force ?? false
      const { courses: next, error } = await fetchHatchCoursesForLibraryWithMeta({ force })
      // Keep prior paint if a race returns empty while we already had courses.
      if (force || next.length > 0 || !coursesLoadedOnce.current || error) {
        setCourses((prev) => {
          if (next.length > 0) return next
          if (error && prev.length > 0) return prev
          return next
        })
      }
      setCoursesLoadError(next.length > 0 ? null : error)
      coursesLoadedOnce.current = true
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('library-courses-loaded', {
            detail: { count: filterCatalogLibraryCourses(next).length },
          }),
        )
      }
      if (!opts?.skipEnsure && !newHireEnsureAttempted.current && !error) {
        // Skip the expensive ensure POST when a new-hire / Sales Ramp course already exists.
        const hasNewHireCourse = next.some((c) => {
          const audience = (c.library_audience || '').toLowerCase()
          const title = (c.title || '').toLowerCase()
          return (
            audience === 'new_hire' ||
            audience.includes('new_hire') ||
            title.includes('new hire') ||
            title.includes('sales ramp') ||
            /_new_hire\b/.test(title)
          )
        })
        if (hasNewHireCourse) {
          newHireEnsureAttempted.current = true
          return
        }
        newHireEnsureAttempted.current = true
        const runEnsure = () => {
          void ensureNewHireProgram().then(async (ensured) => {
            const refreshAfterEnsure = async () => {
              const refreshed = await fetchHatchCoursesForLibraryWithMeta({ force: true })
              if (refreshed.courses.length > 0 || refreshed.error) {
                setCourses(refreshed.courses)
              }
              setCoursesLoadError(refreshed.error)
              window.dispatchEvent(
                new CustomEvent('library-courses-loaded', {
                  detail: { count: filterCatalogLibraryCourses(refreshed.courses).length },
                }),
              )
            }
            if (ensured.contentQueued) {
              const { waitForNewHireContent } = await import('@/lib/library/ensureNewHireProgram')
              void waitForNewHireContent({ maxAttempts: 40, intervalMs: 3000 }).then(() =>
                refreshAfterEnsure(),
              )
            } else if (ensured.ok) {
              void refreshAfterEnsure()
            }
          })
        }
        // Defer ensure so the course grid paints first on cold load.
        if (typeof window !== 'undefined') {
          window.setTimeout(runEnsure, 1_200)
        } else {
          runEnsure()
        }
      }
    } finally {
      setCoursesLoading(false)
    }
  }, [])

  const [generationToast, setGenerationToast] = useState<string | null>(null)

  useResumeLibraryCourseJob(() => {
    void refreshCoursesFromApi({ skipEnsure: true })
  })

  useEffect(() => {
    if (!authInitialized || !userId) return
    const warm = peekLibraryCoursesListCache()
    if (warm && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('library-courses-loaded', {
          detail: { count: filterCatalogLibraryCourses(warm.courses).length },
        }),
      )
    }
    void refreshCoursesFromApi()
  }, [authInitialized, userId, refreshCoursesFromApi])

  const hasGeneratingCourse = useMemo(
    () => courses.some((c) => c.generation_status === 'queued' || c.generation_status === 'running'),
    [courses],
  )

  useEffect(() => {
    if (!hasGeneratingCourse) return
    const id = window.setInterval(() => {
      void refreshCoursesFromApi({ skipEnsure: true, force: true })
    }, 8_000)
    return () => window.clearInterval(id)
  }, [hasGeneratingCourse, refreshCoursesFromApi])

  useEffect(() => {
    const onComplete = (ev: Event) => {
      const detail = (ev as CustomEvent<{ courseId?: string; success?: boolean }>).detail
      void refreshCoursesFromApi({ skipEnsure: true })
      setGenerationToast(
        detail?.success
          ? 'Your course finished generating. It is in your library now.'
          : 'Course outline is in your library — open it to finish lesson generation.',
      )
    }
    window.addEventListener('library-course-generation-complete', onComplete)
    return () => window.removeEventListener('library-course-generation-complete', onComplete)
  }, [refreshCoursesFromApi])

  useEffect(() => {
    const onModulesChanged = () => {
      void refreshModulesFromApi()
      void refreshCoursesFromApi({ skipEnsure: true, force: true })
    }
    window.addEventListener('library-modules-changed', onModulesChanged)
    return () => window.removeEventListener('library-modules-changed', onModulesChanged)
  }, [refreshModulesFromApi, refreshCoursesFromApi])

  const handleTabChange = useCallback(
    (t: LibraryMainTab) => {
      setActiveTab(t)
      const sp = new URLSearchParams(searchParams.toString())
      sp.delete('status')
      if (t === 'courses') sp.delete('tab')
      else sp.set('tab', t)
      const q = sp.toString()
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const courseView =
    activeTab === 'live'
      ? ('published' as const)
      : activeTab === 'drafts'
        ? ('draft' as const)
        : activeTab === 'archived'
          ? ('archived' as const)
          : ('catalog' as const)

  const scrollClass = embedded ? 'w-full min-w-0' : ENTERPRISE_MAIN_SCROLL_CLASS

  return (
    <div className={cn('sn-library-page w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={scrollClass}>
        {embedded ? null : (
          <PageHeader
            className="border-0 bg-transparent px-0 pb-0 pt-0"
            overline="Library"
            title="Training Library"
            description="Create courses, assign them, and track progress."
            backHref="/workspace"
            backLabel="Back to workspace"
            actions={
              <button
                type="button"
                className="btn-primary text-sn-xs font-semibold"
                onClick={() => {
                  router.push('/library/create')
                }}
              >
                + New lesson
              </button>
            }
          />
        )}

        {coursesLoadError ? (
          <div
            className="rounded-xl border border-[color:var(--rb,rgba(255,69,58,0.35))] bg-[color:var(--rt)] px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t1)]"
            role="alert"
          >
            <p className="font-semibold">Could not load your courses</p>
            <p className="mt-1 text-[color:var(--t2)]">{coursesLoadError}</p>
            <button
              type="button"
              className="mt-3 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
              onClick={() => void refreshCoursesFromApi({ skipEnsure: true })}
            >
              Retry
            </button>
          </div>
        ) : null}

        {generationToast ? (
          <div className="rounded-xl border border-[color:var(--gb)] bg-[color:var(--gt)] px-4 py-3 text-sn-sm text-[color:var(--t1)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>{generationToast}</p>
              <button
                type="button"
                className="text-sn-xs font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                onClick={() => setGenerationToast(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-5">
          <LibraryStatsStrip
            catalogCourseCount={catalogCourseCount}
            publishedCourseCount={publishedCourseCount}
            draftCourseCount={draftCourseCount}
            archivedCourseCount={archivedCourseCount}
          />

          {resumeCoachVisible ? (
            <div className="flex flex-col gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sn-sm leading-snug text-[color:var(--t1)]">
                <span className="font-semibold">Coach in progress</span> — continue your new course session where you left off.
              </p>
              <Link
                href="/library/create?resume=1"
                className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white hover:opacity-95"
              >
                Continue →
              </Link>
            </div>
          ) : null}

          <LibraryTabs counts={tabCounts} activeTab={activeTab} onTabChange={handleTabChange} />

          <LibraryCoursesSection
            libraryCourseView={courseView}
            initialCourses={courses}
            coursesLoading={coursesLoading}
            modules={modules}
            onCoursesChange={setCourses}
          />
        </div>
      </div>
    </div>
  )
}
