'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { BookOpen, Layers, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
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
import { DeleteConfirmModal } from '@/components/library/DeleteConfirmModal'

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

export type LibraryCourseListView = 'catalog' | 'published' | 'draft' | 'archived'

type LibraryCoursesSectionProps = {
  initialCourses: LibraryCourse[]
  /** True while Hatch courses are loading on first visit (server always sends an empty list). */
  coursesLoading?: boolean
  modules: TrainingModule[]
  tracks: LearningTrack[]
  onCoursesChange?: (courses: LibraryCourse[]) => void
  /** When set (e.g. from Library tabs), status pills are hidden and the list is scoped to this course status. */
  libraryCourseView?: LibraryCourseListView
}

function LibraryCoursesGridSkeleton() {
  const bar = (className: string) => <div className={cn('sn-sk', className)} aria-hidden />
  return (
    <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading courses">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <li key={i} className="list-none">
          <div
            className="flex flex-col overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]"
            aria-hidden
          >
            {bar('h-32 w-full shrink-0 border-b border-[color:var(--line)]')}
            <div className="flex flex-1 flex-col gap-3 p-5">
              {bar('h-4 w-[85%] rounded-md')}
              {bar('h-4 w-[60%] rounded-md')}
              {bar('mt-1 h-3 w-full rounded-md')}
              {bar('h-3 w-[75%] rounded-md')}
              <div className="mt-auto flex items-center justify-between border-t border-[color:var(--line)] pt-4">
                {bar('h-3 w-24 rounded-md')}
                {bar('h-8 w-20 rounded-lg')}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function LibraryCoursesSection({
  initialCourses,
  coursesLoading = false,
  modules,
  tracks,
  onCoursesChange,
  libraryCourseView = 'catalog',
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
  const [courseToDelete, setCourseToDelete] = useState<LibraryCourse | null>(null)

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

  const coursesForBrowse = useMemo(() => {
    if (libraryCourseView === 'catalog') {
      return showEmptyShells ? courses : filterCatalogLibraryCourses(courses)
    }
    if (libraryCourseView === 'published') {
      return courses.filter((c) => c.status === 'published')
    }
    if (libraryCourseView === 'draft') {
      const base = showEmptyShells ? courses : filterCatalogLibraryCourses(courses)
      return base.filter((c) => c.status === 'draft')
    }
    if (libraryCourseView === 'archived') {
      return courses.filter((c) => c.status === 'archived')
    }
    return courses
  }, [courses, showEmptyShells, libraryCourseView])

  const visibleCourses = useMemo(() => {
    let list = [...coursesForBrowse]
    if (libraryCourseView === 'catalog') {
      if (statusScope === 'draft') list = list.filter((c) => c.status === 'draft')
      if (statusScope === 'published') list = list.filter((c) => c.status === 'published')
    }
    if (audienceScope === 'none') list = list.filter((c) => !c.library_audience)
    else if (audienceScope !== 'all') list = list.filter((c) => c.library_audience === audienceScope)
    return list
  }, [coursesForBrowse, statusScope, audienceScope, libraryCourseView])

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

  const sectionTitle =
    libraryCourseView === 'catalog'
      ? 'Programs & paths'
      : libraryCourseView === 'published'
        ? 'Published courses'
        : libraryCourseView === 'draft'
          ? 'Draft courses'
          : 'Archived courses'

  const sectionBlurb =
    libraryCourseView === 'catalog' ? (
      <p className="mt-1.5 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        A <span className="font-semibold text-[color:var(--t1)]">program</span> is the container (e.g. “New hire week 1”).
        These are your live <span className="font-semibold text-[color:var(--t1)]">Hatch</span> programs — open a course to
        edit blocks, or use Team admin to assign reps.
      </p>
    ) : libraryCourseView === 'published' ? (
      <p className="mt-1.5 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        Courses that are published and available for assignment.
      </p>
    ) : libraryCourseView === 'draft' ? (
      <p className="mt-1.5 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        Courses still in draft. Empty placeholder rows can be shown with “Show shells” when present.
      </p>
    ) : (
      <p className="mt-1.5 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        Programs that have been archived.
      </p>
    )

  return (
    <div className="flex flex-col gap-6 px-8 pb-14 pt-4">
      {/* HEADER */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-widest text-[color:var(--t3)]">Courses</p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[color:var(--t1)]">{sectionTitle}</h2>
          {sectionBlurb}
        </div>
        <Button
          type="button"
          className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-white shadow-sm transition-all hover:opacity-90 active:scale-95"
          disabled={busy}
          onClick={() => void createCourse()}
        >
          <Plus className="mr-2 size-4" aria-hidden />
          New course
        </Button>
      </div>

      {/* CATALOG FILTERS */}
      {courses.length > 0 && libraryCourseView === 'catalog' ? (
        <div className="flex flex-col gap-6 pt-2">
          <div className="flex flex-col gap-6 sm:flex-row sm:gap-10">
            <div>
              <span className="mb-3 block text-[11px] font-bold uppercase tracking-wider text-[color:var(--t3)]">
                Course Status
              </span>
              <div className="flex flex-wrap gap-2.5">
                {STATUS_PILLS.map((p) => {
                  const on = statusScope === p.key
                  return (
                    <button
                      key={p.key}
                      type="button"
                      className={`inline-flex items-center justify-center rounded-xl px-4 py-2 text-[13px] font-medium transition-all ${
                        on
                          ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)] shadow-sm'
                          : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] shadow-sm hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]'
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
              <span className="mb-3 block text-[11px] font-bold uppercase tracking-wider text-[color:var(--t3)]">
                Audience
              </span>
              <div className="flex flex-wrap gap-2.5">
                {AUDIENCE_PILLS.map((p) => {
                  const on = audienceScope === p.key
                  return (
                    <button
                      key={p.key}
                      type="button"
                      className={`inline-flex items-center justify-center rounded-xl px-4 py-2 text-[13px] font-medium transition-all ${
                        on
                          ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)] shadow-sm'
                          : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] shadow-sm hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]'
                      }`}
                      onClick={() => setAudienceScope(p.key)}
                    >
                      {p.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {hiddenShellCount > 0 ? (
            <div className="flex max-w-fit flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 shadow-sm">
              <p className="text-[13px] leading-snug text-[color:var(--t2)]">
                {showEmptyShells
                  ? `Showing all courses including ${hiddenShellCount} empty draft shell${hiddenShellCount === 1 ? '' : 's'}.`
                  : `${hiddenShellCount} empty “Untitled” draft${hiddenShellCount === 1 ? '' : 's'} hidden to keep programs list clean.`}
              </p>
              <button
                type="button"
                className="shrink-0 rounded-lg text-[13px] font-semibold text-[color:var(--blue)] transition-colors hover:underline"
                onClick={() => setShowEmptyShells((v) => !v)}
              >
                {showEmptyShells ? 'Hide shells' : 'Show shells'}
              </button>
            </div>
          ) : null}
        </div>
      ) : courses.length > 0 && libraryCourseView === 'draft' && hiddenShellCount > 0 ? (
        <div className="flex max-w-fit flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 shadow-sm">
          <p className="text-[13px] leading-snug text-[color:var(--t2)]">
            {showEmptyShells
              ? `Showing all drafts including ${hiddenShellCount} empty shell${hiddenShellCount === 1 ? '' : 's'}.`
              : `${hiddenShellCount} empty placeholder draft${hiddenShellCount === 1 ? '' : 's'} hidden.`}
          </p>
          <button
            type="button"
            className="shrink-0 rounded-lg text-[13px] font-semibold text-[color:var(--blue)] transition-colors hover:underline"
            onClick={() => setShowEmptyShells((v) => !v)}
          >
            {showEmptyShells ? 'Hide shells' : 'Show shells'}
          </button>
        </div>
      ) : null}

      {/* NON-CATALOG FILTERS */}
      {courses.length > 0 && libraryCourseView !== 'catalog' ? (
        <div className="flex flex-col gap-6 pt-2">
          <div>
            <span className="mb-3 block text-[11px] font-bold uppercase tracking-wider text-[color:var(--t3)]">
              Audience
            </span>
            <div className="flex flex-wrap gap-2.5">
              {AUDIENCE_PILLS.map((p) => {
                const on = audienceScope === p.key
                return (
                  <button
                    key={p.key}
                    type="button"
                    className={`inline-flex items-center justify-center rounded-xl px-4 py-2 text-[13px] font-medium transition-all ${
                      on
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)] shadow-sm'
                        : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] shadow-sm hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]'
                    }`}
                    onClick={() => setAudienceScope(p.key)}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}

      {libraryCourseView === 'catalog' && tracks.length > 0 ? (
        <p className="text-[13px] text-[color:var(--t3)]">
          <span className="font-semibold text-[color:var(--t2)]">Tracks</span> remain for legacy ordering; prefer courses for
          new work.
        </p>
      ) : null}

      {/* LOADING / EMPTY / GRID */}
      {coursesLoading ? (
        <LibraryCoursesGridSkeleton />
      ) : courses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-6 py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[color:var(--line)] bg-[color:var(--s3)] shadow-sm">
            <BookOpen className="size-8 text-[color:var(--t3)]" aria-hidden />
          </div>
          <h3 className="mt-5 text-[16px] font-bold text-[color:var(--t1)]">No courses yet</h3>
          <p className="mx-auto mt-2 max-w-[50ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            Create a Hatch program here, or generate one from Library → Create. Courses appear as soon as they exist on the
            program.
          </p>
          <Button type="button" variant="outline" className="mt-6 rounded-lg font-medium shadow-sm" disabled={busy} onClick={() => void createCourse()}>
            Create your first course
          </Button>
        </div>
      ) : courses.length > 0 &&
        libraryCourseView === 'catalog' &&
        coursesForBrowse.length === 0 &&
        !showEmptyShells &&
        hiddenShellCount > 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/30 px-6 py-14 text-center shadow-sm">
          <h3 className="text-[16px] font-bold text-[color:var(--t1)]">Only empty draft shells in the database</h3>
          <p className="mx-auto mt-2.5 max-w-[54ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            We hide draft Hatch programs that still use the default “Untitled” name and have no courses. Your real program should appear once it has a title and courses.
          </p>
          <Button type="button" variant="outline" className="mt-6 rounded-lg font-medium shadow-sm" onClick={() => setShowEmptyShells(true)}>
            Show {hiddenShellCount} hidden shell{hiddenShellCount === 1 ? '' : 's'}
          </Button>
        </div>
      ) : visibleCourses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-6 py-14 text-center">
          <h3 className="text-[16px] font-bold text-[color:var(--t1)]">
            {audienceScope === 'all' && coursesForBrowse.length === 0
              ? libraryCourseView === 'published'
                ? 'No published courses yet'
                : libraryCourseView === 'draft'
                  ? 'No draft courses in this view'
                  : libraryCourseView === 'archived'
                    ? 'No archived courses'
                    : 'Nothing to show here'
              : 'No courses match these filters'}
          </h3>
          <p className="mx-auto mt-2 max-w-[50ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            {audienceScope === 'all' && coursesForBrowse.length === 0
              ? libraryCourseView === 'catalog'
                ? 'Try creating a course or adjusting filters.'
                : 'Create or publish a course from the Courses tab, or switch tabs to see other statuses.'
              : `Try another audience, or clear filters to see all ${coursesForBrowse.length} course${
                  coursesForBrowse.length === 1 ? '' : 's'
                } in this view.`}
          </p>
          {audienceScope !== 'all' || (libraryCourseView === 'catalog' && coursesForBrowse.length > 0) ? (
            <Button
              type="button"
              variant="outline"
              className="mt-6 rounded-lg font-medium shadow-sm"
              onClick={() => {
                if (libraryCourseView === 'catalog') setStatusScope('all')
                setAudienceScope('all')
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : (
        /* COURSE GRID */
        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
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
                    onRequestDelete={() => setCourseToDelete(c)}
                  />
                </li>
              )
            }

            const audLabel = libraryAudienceLabel(c.library_audience)
            const audTag = c.library_audience?.trim()

            return (
              <li
                key={c.id}
                className="list-none rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 shadow-sm transition-shadow hover:shadow-md sm:flex sm:items-start sm:justify-between sm:gap-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
                      {c.status}
                    </span>
                    {audLabel && audTag ? (
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${audienceBadgeClass(audTag)}`}
                      >
                        {audLabel}
                      </span>
                    ) : null}
                  </div>
                  <h4 className="mt-2 text-[16px] font-bold text-[color:var(--t1)]">{c.title}</h4>
                  {c.description ? (
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
                      {c.description}
                    </p>
                  ) : null}
                  
                  <div className="mt-4 border-t border-[color:var(--line)] pt-3">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t2)]">
                      <Layers className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                      {c.module_ids.length} course{c.module_ids.length === 1 ? '' : 's'} included
                    </p>
                    {c.module_ids.length > 0 ? (
                      <ol className="marker:text-[color:var(--t3)] mt-3 list-decimal space-y-1.5 pl-6 text-[13px] text-[color:var(--t2)]">
                        {c.module_ids.map((mid) => (
                          <li key={mid}>
                            <Link href={libraryModuleDetailHref(mid)} className="font-medium text-[color:var(--blue)] hover:underline">
                              {moduleTitle(mid)}
                            </Link>
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex shrink-0 flex-col gap-2 sm:mt-0">
                  {showMockAttach ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-lg font-medium shadow-sm"
                        disabled={busy || unassignedModules.length === 0}
                        onClick={() => setAttachFor((x) => (x === c.id ? null : c.id))}
                      >
                        Add course
                      </Button>
                      {attachFor === c.id && unassignedModules.length > 0 ? (
                        <div className="mt-2 w-full min-w-[200px] rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-2 shadow-lg">
                          <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                            Pick a course
                          </p>
                          <ul className="max-h-48 overflow-y-auto pr-1">
                            {unassignedModules.map((m) => (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="w-full rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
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

      {/* MODALS */}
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

      {courseToDelete ? (
        <DeleteConfirmModal
          target="course"
          courseId={courseToDelete.id}
          courseTitle={courseToDelete.title}
          courseStatus={courseToDelete.status}
          onClose={() => setCourseToDelete(null)}
          onConfirmed={() => {
            const removedId = courseToDelete.id
            setCourseToDelete(null)
            setCourses((prev) => {
              const next = prev.filter((x) => x.id !== removedId)
              onCoursesChange?.(next)
              return next
            })
            void refresh()
            window.dispatchEvent(new CustomEvent('library-modules-changed'))
          }}
        />
      ) : null}
    </div>
  )
}