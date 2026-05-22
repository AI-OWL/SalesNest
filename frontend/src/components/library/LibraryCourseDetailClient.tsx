'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Clock,
  FileText,
  Mic,
  Pencil,
  UserPlus,
  Users,
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import {
  countLessons,
  deriveCourseIncludes,
  estimateCourseMinutes,
  formatCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { LibraryCourseCurriculum, type CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { ensureNewHireProgram } from '@/lib/library/ensureNewHireProgram'
import {
  generateHatchModuleContent,
  waitForHatchGeneration,
} from '@/lib/library/courseAdminApi'
import { cn } from '@/lib/utils'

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

type TabId = 'curriculum' | 'about'

const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

/** Inline stat chip used in the header meta row */
function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">{icon}</span>
      {label}
    </span>
  )
}

/** KPI-style stat card matching the workspace tile surface */
function StatCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-h-[120px] flex-col justify-between rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.22)] transition-[box-shadow,border-color] duration-200 hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]">
      <div className="flex size-9 items-center justify-center rounded-xl bg-[color:var(--s4)] ring-1 ring-inset ring-[color:var(--line2)] text-[color:var(--t2)]" aria-hidden="true">
        {icon}
      </div>
      <div>
        <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{label}</dt>
        <dd className="mt-0.5 text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{value}</dd>
      </div>
    </div>
  )
}

export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const [data, setData] = useState<HatchCourseDetailPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>('curriculum')
  const [enrollOpen, setEnrollOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    const res = await authFetch<HatchCourseDetailPayload>(`/api/library/courses/${encodeURIComponent(courseId)}`)
    if (res.error || !res.data) {
      setErr(res.error || 'Could not load course')
      setData(null)
    } else {
      setData(res.data)
    }
    setLoading(false)
  }, [courseId])

  useEffect(() => { void load() }, [load])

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
  const totalMinutes = useMemo(() => estimateCourseMinutes(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(courseId)}`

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
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'items-center justify-center')}>
          <p className="text-[15px] font-medium text-[color:var(--t1)]">{err ?? 'Course not found'}</p>
          <Link href="/library?tab=courses" className="mt-3 text-[13px] font-semibold text-[color:var(--blue)] hover:underline">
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

        {/* ─── Hero header — matches WorkspacePageHeader cadence ─── */}
        <header className="shrink-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>

            {/* Back breadcrumb */}
            <Link
              href="/library?tab=courses"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Library
            </Link>

            {/* Title + actions */}
            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                {/* Eyebrow — mirrors workspace role label */}
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>

                {/* Title */}
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>

                {/* Description */}
                {data.description?.trim() && (
                  <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                    {data.description.trim()}
                  </p>
                )}

                {/* Meta row: stats + status badge */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip icon={<BookOpen className="size-3.5" />} label={`${sortedMods.length} modules`} />
                  <StatChip icon={<FileText className="size-3.5" />} label={`${totalLessons} lessons`} />
                  <StatChip icon={<Clock className="size-3.5" />} label={formatCourseDuration(totalMinutes)} />
                  {aud && <StatChip icon={<Users className="size-3.5" />} label={aud} />}
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', pill.className)}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {pill.label}
                  </span>
                </div>
              </div>

              {/* CTA buttons */}
              <div className="flex shrink-0 items-center gap-2 pt-1">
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

            {/* Warnings */}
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

            {/* Tab bar */}
            <div className="flex border-b border-[color:var(--line)]">
              {(['curriculum', 'about'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={cn(
                    '-mb-px border-b-2 px-5 pb-2.5 pt-1 text-[13px] font-semibold capitalize transition-colors duration-150',
                    tab === id
                      ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                      : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {id === 'curriculum' ? 'Curriculum' : 'About'}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* ─── Tab content ─── */}
        <div className={cn('mx-auto w-full px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          {tab === 'curriculum' ? (
            <LibraryCourseCurriculum
              courseId={courseId}
              hatchEditHref={hatchEdit}
              modules={sortedMods}
              onChanged={() => void load()}
            />
          ) : (
            <section className="space-y-5">
              {/* Description panel */}
              <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Overview</p>
                <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">About this program</h2>
                <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">
                  {data.description?.trim() ||
                    'Built from Company DNA with lessons, practice activities, and voice certification per module.'}
                </p>
                {data.updated_at && (
                  <p className="mt-5 flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
                    <Calendar className="size-3.5" aria-hidden="true" />
                    Last updated {new Date(data.updated_at).toLocaleDateString()}
                  </p>
                )}
              </div>

              {/* KPI stat grid — matches workspace tile surface */}
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <StatCard icon={<BookOpen className="size-4" />} label="Modules" value={String(sortedMods.length)} />
                <StatCard icon={<FileText className="size-4" />} label="Lessons" value={String(totalLessons)} />
                <StatCard icon={<Clock className="size-4" />} label="Duration" value={formatCourseDuration(totalMinutes)} />
                <StatCard icon={<Users className="size-4" />} label="Audience" value={aud ?? 'All reps'} />
                <StatCard icon={<Mic className="size-4" />} label="Role plays" value={String(includes.rolePlays)} />
                <StatCard icon={<Award className="size-4" />} label="Certifications" value={String(includes.assessments)} />
              </dl>
            </section>
          )}
        </div>

        {enrollOpen && (
          <HatchCourseEnrollModal
            courseId={courseId}
            courseTitle={data.title}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))}
          />
        )}
      </div>
    </CourseDetailShell>
  )
}
