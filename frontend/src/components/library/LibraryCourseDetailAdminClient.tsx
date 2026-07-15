'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Pencil,
  Play,
  UserPlus,
  Users,
} from 'lucide-react'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import { getCachedLibraryCourse, setCachedLibraryCourse } from '@/lib/library/courseLessonNavCache'
import {
  countLessons,
  deriveCourseIncludes,
  resolveCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum, type CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import {
  ensureNewHireProgram,
  pollNewHireContentStatus,
} from '@/lib/library/ensureNewHireProgram'
import {
  generateHatchModuleContent,
  waitForHatchGeneration,
} from '@/lib/library/courseAdminApi'
import { cn } from '@/lib/utils'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'

type HatchCourseDetailPayload = {
  id: string
  title: string
  description?: string | null
  status: string
  library_audience?: string | null
  modules: CurriculumModule[]
  updated_at?: string
  stale_module_count?: number
}

function audienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

function statusPill(status: string) {
  const s = status.toLowerCase()
  if (s === 'published') return { label: 'Live', className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  if (s === 'archived') return { label: 'Archived', className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
  return { label: 'Draft', className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
}

const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">{icon}</span>
      {label}
    </span>
  )
}

function payloadFromCache(courseId: string): HatchCourseDetailPayload | null {
  const cached = getCachedLibraryCourse(courseId)
  if (!cached) return null
  return {
    id: cached.id,
    title: formatLibraryCourseTitle(cached.title),
    status: 'draft',
    modules: cached.modules ?? [],
  }
}

/** Admin/owner library course detail — About above curriculum on one scrollable page. */
export function LibraryCourseDetailAdminClient({ courseId }: { courseId: string }) {
  const { toast, show: showToast } = useToast()
  const initialCached = payloadFromCache(courseId)
  const [data, setData] = useState<HatchCourseDetailPayload | null>(initialCached)
  const [loading, setLoading] = useState(!initialCached)
  const [err, setErr] = useState<string | null>(null)
  const [enrollOpen, setEnrollOpen] = useState(false)

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true
    if (!silent) setLoading(true)
    setErr(null)
    try {
      const res = await fetchLibraryCourseById<HatchCourseDetailPayload>(courseId)
      if (res.error || !res.data) {
        if (!silent) {
          setErr(res.error || 'Could not load course')
          setData(null)
        }
        return
      }
      setData({ ...res.data, title: formatLibraryCourseTitle(res.data.title) })
      setCachedLibraryCourse(courseId, {
        id: res.data.id,
        title: formatLibraryCourseTitle(res.data.title),
        modules: res.data.modules ?? [],
      })
    } finally {
      if (!silent) setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void load({ silent: Boolean(getCachedLibraryCourse(courseId)) })
  }, [load, courseId])

  const contentEnsureRef = useRef(false)
  useEffect(() => {
    if (!data || contentEnsureRef.current) return

    const isNewHire = data.library_audience === 'new_hire'
    const emptyModules = [...(data.modules ?? [])].filter(
      (m) => (m.content_blocks?.length ?? 0) === 0,
    )

    if (isNewHire) {
      const dnaBackedEmpty = emptyModules.some((m) => {
        const idx = m.order_index ?? 0
        return idx >= 1 && idx <= 13
      })
      if (!dnaBackedEmpty) return
      contentEnsureRef.current = true
      void (async () => {
        const ensured = await ensureNewHireProgram()
        if (ensured.contentQueued) {
          const { waitForNewHireContent } = await import('@/lib/library/ensureNewHireProgram')
          await waitForNewHireContent()
        } else if (dnaBackedEmpty) {
          const st = await pollNewHireContentStatus()
          if (st.status === 'queued' || st.status === 'running') {
            const { waitForNewHireContent } = await import('@/lib/library/ensureNewHireProgram')
            await waitForNewHireContent()
          } else {
            const { error } = await generateHatchModuleContent(courseId)
            if (!error) await waitForHatchGeneration(courseId)
          }
        }
        await load()
      })()
      return
    }

    if (emptyModules.length === 0) return
    contentEnsureRef.current = true
    void (async () => {
      const { error } = await generateHatchModuleContent(courseId)
      if (!error) await waitForHatchGeneration(courseId)
      await load()
    })()
  }, [data, courseId, load])

  const sortedMods = useMemo(
    () => [...(data?.modules ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [data?.modules],
  )
  const totalLessons = useMemo(() => countLessons(sortedMods), [sortedMods])
  const duration = useMemo(() => resolveCourseDuration(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(courseId)}`
  const learnerPreviewHref = useMemo(() => {
    const firstWithLessons = sortedMods.find((m) => (m.content_blocks?.length ?? 0) > 0)
    if (!firstWithLessons) return null
    const firstBlock = [...(firstWithLessons.content_blocks ?? [])].sort(
      (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
    )[0]
    return buildLibraryLearnerPreviewHref({
      courseId,
      moduleId: firstWithLessons.id,
      blockId: firstBlock?.id,
      returnTo: libraryCourseDetailHref(courseId),
    })
  }, [sortedMods, courseId])

  if (loading) {
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex min-h-0 flex-1')} aria-busy="true">
          <RouteMorphLoading label="Loading course" variant="embedded" />
        </div>
      </CourseDetailShell>
    )
  }

  if (err || !data) {
    const errLine =
      err && err !== 'Not Found' && err !== 'Not found'
        ? err
        : 'This course is missing or you may not have access. Open another course from the Library tab.'
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex flex-col items-center justify-center gap-3 text-center')}>
          <p className="text-[17px] font-semibold text-[color:var(--t1)]">We couldn’t open this course</p>
          <p className="max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">{errLine}</p>
          <Link
            href="/library?tab=courses"
            className="mt-2 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            ← Back to library
          </Link>
        </div>
      </CourseDetailShell>
    )
  }

  const aud = audienceLabel(data.library_audience)
  const isNewHire = data.library_audience === 'new_hire'
  const pill = statusPill(data.status)
  const staleCount =
    data.stale_module_count ?? sortedMods.filter((m) => m.status === 'draft' && m.dna_stale).length
  const emptyLessonModules = sortedMods.filter((m) => (m.content_blocks?.length ?? 0) === 0).length

  return (
    <CourseDetailShell>
      <div className={PAGE_SCROLL}>
        <header className="shrink-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href="/library?tab=courses"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Library
            </Link>

            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>
                {data.description?.trim() && (
                  <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                    {data.description.trim()}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip icon={<BookOpen className="size-3.5" />} label={`${sortedMods.length} modules`} />
                  <StatChip icon={<FileText className="size-3.5" />} label={`${totalLessons} lessons`} />
                  {duration.chipLabel ? (
                    <StatChip icon={<Clock className="size-3.5" />} label={duration.chipLabel} />
                  ) : null}
                  {aud && <StatChip icon={<Users className="size-3.5" />} label={aud} />}
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', pill.className)}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {pill.label}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 pt-1">
                {learnerPreviewHref ? (
                  <Link
                    href={learnerPreviewHref}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Preview as learner
                  </Link>
                ) : null}
                <Link
                  href={hatchEdit}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit
                </Link>
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white transition-opacity duration-150 hover:opacity-90"
                  onClick={() => setEnrollOpen(true)}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Assign
                </button>
              </div>
            </div>

            {(emptyLessonModules > 0 || staleCount > 0) && (
              <div className="mb-5 flex flex-wrap gap-2">
                {emptyLessonModules > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)]">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    {emptyLessonModules} {emptyLessonModules === 1 ? 'module' : 'modules'} without lessons
                  </span>
                )}
                {staleCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--ab)] bg-[color:var(--at)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--a)]">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {staleCount} stale {staleCount === 1 ? 'module' : 'modules'}
                  </span>
                )}
              </div>
            )}

          </div>
        </header>

        <div className={cn('mx-auto w-full space-y-10 px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          <LibraryCourseAboutTab
            description={
              data.description?.trim() ||
              'Built from Company DNA with lessons, practice activities, and voice certification per module.'
            }
            updatedAt={data.updated_at}
            audienceLabel={aud}
            isNewHire={isNewHire}
            statusLabel={pill.label}
            statusClassName={pill.className}
            modules={sortedMods}
            totalLessons={totalLessons}
            includes={includes}
            inPanel
          />
          <LibraryCourseCurriculum
            courseId={courseId}
            hatchEditHref={hatchEdit}
            modules={sortedMods}
            onChanged={() => void load()}
          />
        </div>

        {enrollOpen && (
          <HatchCourseEnrollModal
            courseId={courseId}
            courseTitle={data.title}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => {
              showToast('Course assigned successfully.', 'success')
              dispatchHatchEnrollmentsChanged()
            }}
          />
        )}
        <Toast toast={toast} />
      </div>
    </CourseDetailShell>
  )
}
