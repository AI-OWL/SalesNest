'use client'

import { useMemo, useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { LibraryCourse, TrainingModule, LearningTrack } from '@/types/module'
import { PageHeader } from '@/components/ui/PageHeader'
import { LibraryTabs, type LibraryMainTab } from '@/components/library/LibraryTabs'
import { TracksSection } from '@/components/library/TracksSection'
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

type LibraryBodyProps = {
  initialModules: TrainingModule[]
  initialTracks: LearningTrack[]
  initialCourses: LibraryCourse[]
}

function tabFromSearchParams(sp: { get: (key: string) => string | null }): LibraryMainTab {
  const tab = sp.get('tab')
  if (tab === 'tracks') return 'tracks'
  if (tab === 'live') return 'live'
  if (tab === 'drafts' || sp.get('status') === 'drafts') return 'drafts'
  if (tab === 'archived') return 'archived'
  if (tab === 'courses') return 'courses'
  return 'courses'
}

export function LibraryBody({ initialModules, initialTracks, initialCourses }: LibraryBodyProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [modules, setModules] = useState<TrainingModule[]>(initialModules)
  const [tracks, setTracks] = useState<LearningTrack[]>(initialTracks)
  const cachedList = peekLibraryCoursesListCache()
  const [courses, setCourses] = useState<LibraryCourse[]>(
    () => cachedList?.courses ?? initialCourses,
  )
  const [coursesLoading, setCoursesLoading] = useState(() => !cachedList)
  const [coursesLoadError, setCoursesLoadError] = useState<string | null>(
    () => cachedList?.error ?? null,
  )
  const coursesLoadedOnce = useRef(Boolean(cachedList))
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

  const refreshTracks = useCallback(async () => {
    const res = await fetch('/api/tracks')
    if (res.ok) setTracks((await res.json()) as LearningTrack[])
  }, [])

  const refreshModulesFromApi = useCallback(async () => {
    const res = await fetch('/api/modules', { credentials: 'include' })
    if (res.ok) setModules((await res.json()) as TrainingModule[])
  }, [])

  const refreshCoursesFromApi = useCallback(async (opts?: { skipEnsure?: boolean }) => {
    const warm = peekLibraryCoursesListCache()
    const isInitial = !coursesLoadedOnce.current
    if (isInitial && !warm) setCoursesLoading(true)
    try {
      const { courses: next, error } = await fetchHatchCoursesForLibraryWithMeta({ force: true })
      setCourses(next)
      setCoursesLoadError(error)
      coursesLoadedOnce.current = true
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('library-courses-loaded', {
            detail: { count: filterCatalogLibraryCourses(next).length },
          }),
        )
      }
      if (!opts?.skipEnsure && !newHireEnsureAttempted.current && !error) {
        newHireEnsureAttempted.current = true
        const runEnsure = () => {
          void ensureNewHireProgram().then(async (ensured) => {
            const refreshAfterEnsure = async () => {
              const refreshed = await fetchHatchCoursesForLibraryWithMeta({ force: true })
              setCourses(refreshed.courses)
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
        if (typeof window !== 'undefined') {
          window.setTimeout(runEnsure, 200)
        } else {
          runEnsure()
        }
      }
    } finally {
      if (isInitial) setCoursesLoading(false)
    }
  }, [])

  const [generationToast, setGenerationToast] = useState<string | null>(null)

  useResumeLibraryCourseJob(() => {
    void refreshCoursesFromApi({ skipEnsure: true })
  })

  useEffect(() => {
    const warm = peekLibraryCoursesListCache()
    if (warm && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('library-courses-loaded', {
          detail: { count: filterCatalogLibraryCourses(warm.courses).length },
        }),
      )
    }
    void refreshCoursesFromApi()
  }, [refreshCoursesFromApi])

  const hasGeneratingCourse = useMemo(
    () => courses.some((c) => c.generation_status === 'queued' || c.generation_status === 'running'),
    [courses],
  )

  useEffect(() => {
    if (!hasGeneratingCourse) return
    const id = window.setInterval(() => {
      void refreshCoursesFromApi({ skipEnsure: true })
    }, 4000)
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
      void refreshCoursesFromApi({ skipEnsure: true })
      void refreshTracks()
    }
    window.addEventListener('library-modules-changed', onModulesChanged)
    return () => window.removeEventListener('library-modules-changed', onModulesChanged)
  }, [refreshModulesFromApi, refreshCoursesFromApi, refreshTracks])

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

  return (
    <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          relaxedTitleSpacing
          overline="Library"
          title="Training Library"
          description="Create lessons for onboarding or programs, attach multiple modules to each lesson, pull context from Company DNA when it’s ready, and track how reps progress — all in one place."
          backHref="/workspace"
          backLabel="Back to workspace"
          actions={
            <>
              <Link
                href="/library/lesson-ui-test"
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
              >
                Lesson UI test
              </Link>
              <button
                type="button"
                className="btn-primary text-[12px] font-semibold"
                onClick={() => router.push('/library/create')}
              >
                + New lesson
              </button>
            </>
          }
        />

        {coursesLoadError ? (
          <div
            className="mx-7 -mt-2 rounded-xl border border-[color:var(--rb,rgba(255,69,58,0.35))] bg-[color:var(--rt)] px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t1)]"
            role="alert"
          >
            <p className="font-semibold">Could not load your courses</p>
            <p className="mt-1 text-[color:var(--t2)]">{coursesLoadError}</p>
            <button
              type="button"
              className="mt-3 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              onClick={() => void refreshCoursesFromApi({ skipEnsure: true })}
            >
              Retry
            </button>
          </div>
        ) : null}

        {generationToast ? (
          <div className="mx-7 -mt-2 rounded-xl border border-[color:var(--gb)] bg-[color:var(--gt)] px-4 py-3 text-[13px] text-[color:var(--t1)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>{generationToast}</p>
              <button
                type="button"
                className="text-[12px] font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                onClick={() => setGenerationToast(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-6 sm:gap-7">
          <LibraryStatsStrip
            catalogCourseCount={catalogCourseCount}
            publishedCourseCount={publishedCourseCount}
            draftCourseCount={draftCourseCount}
            archivedCourseCount={archivedCourseCount}
            trackCount={tracks.length}
          />

          {resumeCoachVisible ? (
            <div className="px-7 pt-1">
              <div className="flex flex-col gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] leading-snug text-[color:var(--t1)]">
                  <span className="font-semibold">Coach in progress</span> — continue your new course session where you left off.
                </p>
                <Link
                  href="/library/create?resume=1"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-95"
                >
                  Continue →
                </Link>
              </div>
            </div>
          ) : null}

          <LibraryTabs counts={tabCounts} trackCount={tracks.length} activeTab={activeTab} onTabChange={handleTabChange} />

          {activeTab === 'tracks' ? (
            <TracksSection tracks={tracks} onEditTrack={(id) => router.push(`/library/tracks/${id}`)} />
          ) : (
            <LibraryCoursesSection
              key={activeTab}
              libraryCourseView={courseView}
              initialCourses={courses}
              coursesLoading={coursesLoading}
              modules={modules}
              tracks={tracks}
              onCoursesChange={setCourses}
            />
          )}
        </div>
      </div>
    </div>
  )
}
