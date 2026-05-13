'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { BookOpen, Layers, Plus } from 'lucide-react'
import type { LearningTrack, LibraryCourse, TrainingModule } from '@/types/module'
import { Button } from '@/components/ui/button'
import { libraryModuleDetailHref, libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { authFetch } from '@/lib/api/authFetch'
import {
  countHiddenEmptyDraftShells,
  fetchHatchCoursesForLibrary,
  filterCatalogLibraryCourses,
} from '@/lib/library/hatchCoursesForLibrary'
import { LibraryCourseGridCard } from '@/components/library/LibraryCourseGridCard'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'

function libraryAudienceLabel(tag: string | null | undefined): string | null {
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

function audienceBadgeClass(tag: string): string {
  if (tag === 'new_hire') return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
  if (tag === 'experienced') return 'bg-sky-500/15 text-sky-900 dark:text-sky-100'
  if (tag === 'existing') return 'bg-violet-500/15 text-violet-900 dark:text-violet-100'
  if (tag === 'manager') return 'bg-amber-500/15 text-amber-900 dark:text-amber-100'
  if (tag === 'all_reps') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
}

type LibraryCoursesSectionProps = {
  initialCourses: LibraryCourse[]
  modules: TrainingModule[]
  tracks: LearningTrack[]
  onCoursesChange?: (courses: LibraryCourse[]) => void
}

export function LibraryCoursesSection({
  initialCourses,
  modules,
  tracks,
  onCoursesChange,
}: LibraryCoursesSectionProps) {
  const [courses, setCourses] = useState<LibraryCourse[]>(initialCourses)
  const [busy, setBusy] = useState(false)
  const [attachFor, setAttachFor] = useState<string | null>(null)
  const [statusScope, setStatusScope] = useState<'all' | 'draft' | 'published'>('all')
  const [audienceScope, setAudienceScope] = useState<
    'all' | 'new_hire' | 'experienced' | 'existing' | 'manager' | 'all_reps' | 'mixed' | 'none'
  >('all')
  const [showEmptyShells, setShowEmptyShells] = useState(false)
  const [enrollCourse, setEnrollCourse] = useState<LibraryCourse | null>(null)

  useEffect(() => {
    setCourses(initialCourses)
  }, [initialCourses])

  const refresh = useCallback(async () => {
    const data = await fetchHatchCoursesForLibrary()
    setCourses(data)
    onCoursesChange?.(data)
  }, [onCoursesChange])

  const unassignedModules = useMemo(
    () => modules.filter((m) => !m.course_id && m.status !== 'archived'),
    [modules],
  )

  const createCourse = async () => {
    setBusy(true)
    try {
      const title = window.prompt('Course title', 'New hire ramp')?.trim()
      if (title == null) return
      const res = await authFetch<{ id: string }>(`/api/library/courses`, {
        method: 'POST',
        body: JSON.stringify({ title: title || 'Untitled course', description: '' }),
      })
      if (!res.error) await refresh()
    } finally {
      setBusy(false)
    }
  }

  const attachModule = async (courseId: string, moduleId: string) => {
    setBusy(true)
    try {
      const r = await authFetch<unknown>(
        `/api/library/courses/${encodeURIComponent(courseId)}/modules`,
        {
          method: 'POST',
          body: JSON.stringify({ module_id: moduleId }),
        },
      )
      if (!r.error) {
        setAttachFor(null)
        await refresh()
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
      }
    } finally {
      setBusy(false)
    }
  }

  const moduleTitle = (id: string) => modules.find((m) => m.id === id)?.title ?? id

  const hiddenShellCount = useMemo(() => countHiddenEmptyDraftShells(courses), [courses])

  const coursesForBrowse = useMemo(
    () => (showEmptyShells ? courses : filterCatalogLibraryCourses(courses)),
    [courses, showEmptyShells],
  )

  const visibleCourses = useMemo(() => {
    let list = [...coursesForBrowse]
    if (statusScope === 'draft') list = list.filter((c) => c.status === 'draft')
    if (statusScope === 'published') list = list.filter((c) => c.status === 'published')
    if (audienceScope === 'none') list = list.filter((c) => !c.library_audience)
    else if (audienceScope !== 'all') list = list.filter((c) => c.library_audience === audienceScope)
    return list
  }, [coursesForBrowse, statusScope, audienceScope])

  const STATUS_PILLS: { key: typeof statusScope; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Drafts' },
    { key: 'published', label: 'Published' },
  ]
  const AUDIENCE_PILLS: { key: typeof audienceScope; label: string }[] = [
    { key: 'all', label: 'All audiences' },
    { key: 'new_hire', label: 'New hires' },
    { key: 'experienced', label: 'Experienced' },
    { key: 'existing', label: 'Existing reps' },
    { key: 'manager', label: 'Managers' },
    { key: 'all_reps', label: 'All reps' },
    { key: 'mixed', label: 'Mixed' },
    { key: 'none', label: 'Unlabeled' },
  ]

  return (
    <div className="flex flex-col gap-5 px-7 pb-12 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Courses</p>
          <h2 className="mt-1 text-lg font-semibold text-[color:var(--t1)]">Programs & paths</h2>
          <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
            A <span className="font-medium text-[color:var(--t1)]">course</span> is the container (e.g. “New hire week 1”).
            These programs are your live <span className="font-medium text-[color:var(--t1)]">Hatch</span> courses — open a
            module to edit blocks, or use Team admin to assign reps.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="rounded-xl bg-[color:var(--blue)] text-white hover:opacity-95"
          disabled={busy}
          onClick={() => void createCourse()}
        >
          <Plus className="mr-1.5 size-4" aria-hidden />
          New course
        </Button>
      </div>

      {courses.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-[color:var(--s3)]/90 p-4 ring-1 ring-white/[0.06]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Course status</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {STATUS_PILLS.map((p) => {
                const on = statusScope === p.key
                return (
                  <button
                    key={p.key}
                    type="button"
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      on
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]'
                        : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:text-[color:var(--t1)]'
                    }`}
                    onClick={() => setStatusScope(p.key)}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Audience</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AUDIENCE_PILLS.map((p) => {
                const on = audienceScope === p.key
                return (
                  <button
                    key={p.key}
                    type="button"
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      on
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]'
                        : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:text-[color:var(--t1)]'
                    }`}
                    onClick={() => setAudienceScope(p.key)}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>
          {hiddenShellCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line)]/80 pt-3">
              <p className="text-[12px] leading-snug text-[color:var(--t2)]">
                {showEmptyShells
                  ? `Showing all courses including ${hiddenShellCount} empty draft shell${hiddenShellCount === 1 ? '' : 's'}.`
                  : `${hiddenShellCount} empty “Untitled” draft${hiddenShellCount === 1 ? '' : 's'} with no modules are hidden so counts match real programs.`}
              </p>
              <button
                type="button"
                className="shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                onClick={() => setShowEmptyShells((v) => !v)}
              >
                {showEmptyShells ? 'Hide shells' : 'Show shells'}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {tracks.length > 0 ? (
        <p className="text-[12px] text-[color:var(--t3)]">
          <span className="font-medium text-[color:var(--t2)]">Tracks</span> remain for legacy ordering; prefer courses for
          new work.
        </p>
      ) : null}

      {courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-12 text-center">
          <BookOpen className="mx-auto size-9 text-[color:var(--t3)]" aria-hidden />
          <p className="mt-3 text-[14px] font-semibold text-[color:var(--t1)]">No courses yet</p>
          <p className="mx-auto mt-1 max-w-[44ch] text-[13px] text-[color:var(--t2)]">
            Create a Hatch course here, or generate one from Library → Create. Modules appear as soon as they exist on the
            course.
          </p>
          <Button type="button" variant="outline" className="mt-5 rounded-xl" disabled={busy} onClick={() => void createCourse()}>
            Create your first course
          </Button>
        </div>
      ) : coursesForBrowse.length === 0 && !showEmptyShells && hiddenShellCount > 0 ? (
        <div className="rounded-2xl bg-[color:var(--s2)] px-6 py-10 text-center ring-1 ring-white/[0.06]">
          <p className="text-[14px] font-semibold text-[color:var(--t1)]">Only empty draft shells in the database</p>
          <p className="mx-auto mt-2 max-w-[48ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
            We hide draft Hatch courses that still use the default “Untitled” name and have zero modules — that is usually
            abandoned wizard noise, not a real program. Your real course should appear once it has a title and modules.
          </p>
          <Button type="button" variant="outline" className="mt-5 rounded-xl" onClick={() => setShowEmptyShells(true)}>
            Show {hiddenShellCount} hidden shell{hiddenShellCount === 1 ? '' : 's'}
          </Button>
        </div>
      ) : visibleCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-10 text-center">
          <p className="text-[14px] font-semibold text-[color:var(--t1)]">No courses match these filters</p>
          <p className="mx-auto mt-1 max-w-[44ch] text-[13px] text-[color:var(--t2)]">
            Try another status or audience, or clear filters to see all {coursesForBrowse.length} course
            {coursesForBrowse.length === 1 ? '' : 's'} in this view.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 rounded-xl"
            onClick={() => {
              setStatusScope('all')
              setAudienceScope('all')
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleCourses.map((c) => {
            const isHatch = c.course_source === 'hatch'
            const showMockAttach = !isHatch
            const outline = c.hatch_module_outline
            const modCount =
              outline && outline.length > 0 ? outline.length : c.module_ids.length

            if (isHatch) {
              return (
                <li key={c.id} className="min-w-0 list-none">
                  <LibraryCourseGridCard
                    course={c}
                    moduleCount={modCount}
                    onRequestAssign={() => setEnrollCourse(c)}
                  />
                </li>
              )
            }

            const audLabel = libraryAudienceLabel(c.library_audience)
            const audTag = c.library_audience?.trim()

            return (
              <li
                key={c.id}
                className="list-none rounded-2xl bg-[color:var(--s2)] p-4 ring-1 ring-white/[0.06] sm:flex sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{c.status}</p>
                    {audLabel && audTag ? (
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${audienceBadgeClass(audTag)}`}
                      >
                        {audLabel}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[15px] font-semibold text-[color:var(--t1)]">{c.title}</p>
                  {c.description ? (
                    <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{c.description}</p>
                  ) : null}
                  <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[color:var(--t2)]">
                    <Layers className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                    {c.module_ids.length} module{c.module_ids.length === 1 ? '' : 's'}
                  </p>
                  {c.module_ids.length > 0 ? (
                    <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[12px] text-[color:var(--t2)]">
                      {c.module_ids.map((mid) => (
                        <li key={mid}>
                          <Link href={libraryModuleDetailHref(mid)} className="text-[color:var(--blue)] hover:underline">
                            {moduleTitle(mid)}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
                <div className="mt-3 flex shrink-0 flex-col gap-2 sm:mt-0">
                  {showMockAttach ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl"
                        disabled={busy || unassignedModules.length === 0}
                        onClick={() => setAttachFor((x) => (x === c.id ? null : c.id))}
                      >
                        Add module
                      </Button>
                      {attachFor === c.id && unassignedModules.length > 0 ? (
                        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-2">
                          <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                            Pick a module
                          </p>
                          <ul className="max-h-40 overflow-y-auto">
                            {unassignedModules.map((m) => (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="w-full rounded-lg px-2 py-1.5 text-left text-[12px] text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
                                  onClick={() => void attachModule(c.id, m.id)}
                                >
                                  {m.title}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {enrollCourse ? (
        <HatchCourseEnrollModal
          courseId={enrollCourse.id}
          courseTitle={enrollCourse.title}
          onClose={() => setEnrollCourse(null)}
          onEnrolled={() => {
            window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))
          }}
        />
      ) : null}
    </div>
  )
}
