'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, Calendar, UserPlus } from 'lucide-react'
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
import { ensureNewHireProgram } from '@/lib/library/ensureNewHireProgram'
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

/** Scrollable course detail — required inside AppShell `overflow-hidden` + 100dvh. */
const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pb-14',
)

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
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

  useEffect(() => {
    void load()
  }, [load])

  const newHireEnsureRef = useRef(false)
  useEffect(() => {
    if (!data || data.library_audience !== 'new_hire' || newHireEnsureRef.current) return
    const dnaBackedEmpty = [...(data.modules ?? [])].some((m) => {
      const idx = m.order_index ?? 0
      const isNewHireModule = idx >= 1 && idx <= 13
      return isNewHireModule && (m.content_blocks?.length ?? 0) === 0
    })
    if (!dnaBackedEmpty) return
    newHireEnsureRef.current = true
    void (async () => {
      await ensureNewHireProgram()
      await load()
    })()
  }, [data, load])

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
        <div className={PAGE_SCROLL} aria-busy="true">
          <div className={cn('mx-auto w-full space-y-4 px-5 pt-6 sm:px-8', WORKSPACE_CONTENT_MAX)}>
            <div className="sn-sk h-24 rounded-xl" />
            <div className="sn-sk h-[480px] rounded-xl" />
          </div>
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
      {/* Header — scrolls with page (no nested scroll trap) */}
      <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--s1)]">
        <div className={cn('mx-auto w-full px-5 py-4 sm:px-8 sm:py-5', WORKSPACE_CONTENT_MAX)}>
          <Link
            href="/library?tab=courses"
            className="text-[12px] font-medium text-[color:var(--blue)] hover:underline"
          >
            ← Library
          </Link>

          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {isNewHire ? (
                  <span className="rounded-full bg-[color:var(--put)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[color:var(--pu)]">
                    Sales ramp
                  </span>
                ) : null}
                <span className={cn('rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase', pill.className)}>
                  {pill.label}
                </span>
              </div>
              <h1 className="text-xl font-bold text-[color:var(--t1)] sm:text-2xl">{data.title}</h1>
              <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
                {sortedMods.length} modules · {totalLessons} lessons · {formatCourseDuration(totalMinutes)}
                {aud ? ` · ${aud}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className="h-9 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
                onClick={() => setEnrollOpen(true)}
              >
                <UserPlus className="mr-1.5 inline size-4 align-text-bottom" aria-hidden />
                Assign
              </button>
              <Link
                href={hatchEdit}
                className="inline-flex h-9 items-center rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
              >
                Hatch
              </Link>
            </div>
          </div>

          {(emptyLessonModules > 0 || staleCount > 0) && (
            <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
              {emptyLessonModules > 0 ? (
                <span className="rounded-md bg-[color:var(--bt)] px-2 py-1 text-[color:var(--blue)]">
                  {emptyLessonModules} modules without lessons
                </span>
              ) : null}
              {staleCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--at)] px-2 py-1 text-[color:var(--a)]">
                  <AlertTriangle className="size-3" aria-hidden />
                  {staleCount} stale
                </span>
              ) : null}
            </div>
          )}

          <div className="mt-4 flex border-b border-[color:var(--line)]">
            {(
              [
                ['curriculum', 'Curriculum'],
                ['about', 'About'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={cn(
                  '-mb-px border-b-2 px-4 py-2.5 text-[13px] font-semibold',
                  tab === id
                    ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                    : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className={cn('mx-auto w-full px-5 py-5 sm:px-8 sm:py-6', WORKSPACE_CONTENT_MAX)}>
        {tab === 'curriculum' ? (
          <LibraryCourseCurriculum
            courseId={courseId}
            hatchEditHref={hatchEdit}
            modules={sortedMods}
            onChanged={() => void load()}
          />
        ) : (
          <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 sm:p-6">
            <h2 className="text-base font-bold text-[color:var(--t1)]">About this program</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
              {data.description?.trim() ||
                'Built from Company DNA with lessons, practice activities, and voice certification per module.'}
            </p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <SummaryItem label="Audience" value={aud ?? 'All reps'} />
              <SummaryItem label="Modules" value={String(sortedMods.length)} />
              <SummaryItem label="Lessons" value={String(totalLessons)} />
              <SummaryItem label="Duration" value={formatCourseDuration(totalMinutes)} />
              <SummaryItem label="Role plays" value={String(includes.rolePlays)} />
              <SummaryItem label="Certifications" value={String(includes.assessments)} />
            </dl>
            {data.updated_at ? (
              <p className="mt-4 flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
                <Calendar className="size-3.5" aria-hidden />
                Last updated {new Date(data.updated_at).toLocaleDateString()}
              </p>
            ) : null}
          </section>
        )}
      </div>

      {enrollOpen ? (
        <HatchCourseEnrollModal
          courseId={courseId}
          courseTitle={data.title}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={() => window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))}
        />
      ) : null}
    </div>
    </CourseDetailShell>
  )
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold text-[color:var(--t1)]">{value}</dd>
    </div>
  )
}
