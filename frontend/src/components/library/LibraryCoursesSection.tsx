'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { isStaffRole } from '@/lib/auth/roles'
import {
  loadTeamMembers,
  teamMembersQueryKey,
  teamMembersStaleMs,
} from '@/features/team/teamMembersQuery'
import Link from 'next/link'
import { Layers, AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LibraryCourse, TrainingModule } from '@/types/module'
import { Button } from '@/components/ui/button'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { LibraryCreateCourseEmptyState } from '@/components/library/LibraryCreateCourseEmptyState'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'
import { authFetch } from '@/lib/api/authFetch'
import {
  countHiddenEmptyDraftShells,
  fetchHatchCoursesForLibraryWithMeta,
  filterCatalogLibraryCourses,
  removeCoursesFromLibraryListCache,
} from '@/lib/library/hatchCoursesForLibrary'
import { clearLibraryCourseJobForCourse } from '@/lib/library/libraryCourseGenerationJob'
import { restoreHatchCourseToDraft } from '@/lib/library/courseAdminApi'
import { LibraryCourseGridCard } from '@/components/library/LibraryCourseGridCard'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation'
import { DeleteConfirmModal } from '@/components/library/DeleteConfirmModal'
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections'
import {
  LibraryCourseListToolbar,
  LibraryCourseSearchInput,
} from '@/components/library/LibraryCourseListToolbar'
import { LibraryBulkActionBar } from '@/components/library/LibraryBulkActionBar'
import { BulkDeleteCoursesModal } from '@/components/library/BulkDeleteCoursesModal'
import {
  courseMatchesSearch,
  isLibraryCourseDeletable,
} from '@/components/library/libraryCourseSearch'
import {
  courseMatchesAudienceScope,
  LIBRARY_AUDIENCE_FILTER_OPTIONS,
  type LibraryAudienceScope,
} from '@/lib/library/libraryAudienceFilters'
import {
  libraryAudienceReviewLabel,
  normalizeLibraryAudienceTag,
} from '@/lib/library/libraryAudienceLabels'
import {
  courseOutlineIsPlanned,
  resolveLibraryCourseModuleCount,
  resolveLibraryCourseModuleOutline,
} from '@/lib/library/resolveCourseModuleOutline'
import { findDuplicateCourseTitles } from '@/lib/library/libraryCourseDuplicates'

function audienceBadgeClass(tag: string): string {
  const canonical = normalizeLibraryAudienceTag(tag) ?? tag
  if (canonical === 'new_hire') return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
  if (canonical === 'experienced') return 'bg-sky-500/15 text-sky-900 dark:text-sky-100'
  if (canonical === 'existing') return 'bg-violet-500/15 text-violet-900 dark:text-violet-100'
  if (canonical === 'manager') return 'bg-amber-500/15 text-amber-900 dark:text-amber-100'
  if (canonical === 'all_reps') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
}

export type LibraryCourseListView = 'catalog' | 'published' | 'draft' | 'archived'

type LibraryCoursesSectionProps = {
  initialCourses: LibraryCourse[]
  /** True while Hatch courses are loading on first visit (server always sends an empty list). */
  coursesLoading?: boolean
  modules: TrainingModule[]
  onCoursesChange?: (courses: LibraryCourse[]) => void
  /** When set (e.g. from Library tabs), status pills are hidden and the list is scoped to this course status. */
  libraryCourseView?: LibraryCourseListView
}

function audienceScopeFromSearchParam(raw: string | null): LibraryAudienceScope {
  if (!raw) return 'all'
  const allowed = new Set(LIBRARY_AUDIENCE_FILTER_OPTIONS.map((o) => o.key))
  return allowed.has(raw as LibraryAudienceScope) ? (raw as LibraryAudienceScope) : 'all'
}

function LibraryCoursesEmptyPanel({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-11 text-center"
      role="status"
    >
      <p className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">{title}</p>
      {description ? (
        <p className="mt-2 max-w-[40ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">{description}</p>
      ) : null}
      {actionLabel && onAction ? (
        <button
          type="button"
          className="mt-4 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:underline"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}

export function LibraryCoursesSection({
  initialCourses: courses,
  coursesLoading = false,
  modules,
  onCoursesChange,
  libraryCourseView = 'catalog',
}: LibraryCoursesSectionProps) {
  const role = useAuthStore((s) => s.role)
  /** Owners and admins share the same course grid (ProjectCard + manage actions). Reps stay browse-only. */
  const canManageLibrary = isStaffRole(role)
  const queryClient = useQueryClient()
  const { toast, show: showToast } = useToast()
  const searchParams = useSearchParams()

  // Warm team roster cache so "Assign course" opens with reps already loaded.
  useQuery({
    queryKey: teamMembersQueryKey,
    queryFn: loadTeamMembers,
    enabled: canManageLibrary,
    staleTime: teamMembersStaleMs,
  })

  const [busy, setBusy] = useState(false)
  const [attachFor, setAttachFor] = useState<string | null>(null)
  const [statusScope, setStatusScope] = useState<'all' | 'draft' | 'published'>('all')
  const [audienceScope, setAudienceScope] = useState<LibraryAudienceScope>(() =>
    audienceScopeFromSearchParam(searchParams.get('audience')),
  )
  const [showEmptyShells, setShowEmptyShells] = useState(false)

  useEffect(() => {
    setAudienceScope(audienceScopeFromSearchParam(searchParams.get('audience')))
  }, [searchParams])
  const [enrollCourse, setEnrollCourse] = useState<LibraryCourse | null>(null)
  const [courseToDelete, setCourseToDelete] = useState<LibraryCourse | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [restoringCourseId, setRestoringCourseId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const refresh = useCallback(async () => {
    const { courses: data } = await fetchHatchCoursesForLibraryWithMeta({ force: true })
    onCoursesChange?.(data)
  }, [onCoursesChange])

  const restoreCourse = useCallback(
    async (course: LibraryCourse) => {
      setRestoringCourseId(course.id)
      const result = await restoreHatchCourseToDraft(course.id)
      if (!result.ok) {
        showToast(result.error || 'Could not restore this course.', 'error')
        setRestoringCourseId(null)
        return
      }
      onCoursesChange?.(
        courses.map((item) =>
          item.id === course.id ? { ...item, status: 'draft' as const } : item,
        ),
      )
      setRestoringCourseId(null)
      showToast('Course restored as a draft.', 'success')
      await refresh()
    },
    [courses, onCoursesChange, refresh, showToast],
  )

  const applyCourseRemoval = useCallback(
    (removedIds: string[]) => {
      const removed = new Set(
        removedIds.map((id) => id.trim().toLowerCase()).filter(Boolean),
      )
      if (removed.size === 0) return
      for (const id of removedIds) {
        clearLibraryCourseJobForCourse(id.trim())
      }
      removeCoursesFromLibraryListCache(removedIds)
      onCoursesChange?.(
        courses.filter((c) => !removed.has((c.id || '').trim().toLowerCase())),
      )
    },
    [courses, onCoursesChange],
  )

  const unassignedModules = useMemo(
    () => modules.filter((m) => !m.course_id && m.status !== 'archived'),
    [modules],
  )

  const moduleTitle = (id: string) => modules.find((m) => m.id === id)?.title ?? id

  const attachModule = async (courseId: string, moduleId: string) => {
    setBusy(true)
    try {
      const libMod = modules.find((m) => m.id === moduleId)
      const r = await authFetch<unknown>(
        `/api/hatch/courses/${encodeURIComponent(courseId)}/modules`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: (libMod?.title || 'Module').slice(0, 500),
            description: (libMod?.description || '').slice(0, 8000) || null,
            is_required: true,
            has_milestone_call: false,
            has_assessment_quiz: false,
          }),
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
    if (audienceScope !== 'all') {
      list = list.filter((c) => courseMatchesAudienceScope(c, audienceScope))
    }
    return list
  }, [coursesForBrowse, statusScope, audienceScope, libraryCourseView])

  const audienceCounts = useMemo(() => {
    const counts: Partial<Record<LibraryAudienceScope, number>> = {
      all: coursesForBrowse.length,
    }
    for (const opt of LIBRARY_AUDIENCE_FILTER_OPTIONS) {
      if (opt.key === 'all') continue
      counts[opt.key] = coursesForBrowse.filter((c) => courseMatchesAudienceScope(c, opt.key)).length
    }
    return counts
  }, [coursesForBrowse])

  const searchedCourses = useMemo(
    () => visibleCourses.filter((c) => courseMatchesSearch(c, searchQuery)),
    [visibleCourses, searchQuery],
  )

  const { duplicateCourseIds, duplicateTitleNames } = useMemo(
    () => findDuplicateCourseTitles(courses),
    [courses],
  )

  const hasActiveFilters = useMemo(
    () =>
      searchQuery.trim() !== '' ||
      audienceScope !== 'all' ||
      (libraryCourseView === 'catalog' && statusScope !== 'all'),
    [searchQuery, audienceScope, libraryCourseView, statusScope],
  )

  const clearAllFilters = useCallback(() => {
    setSearchQuery('')
    setStatusScope('all')
    setAudienceScope('all')
  }, [])

  const selectableInView = useMemo(
    () => searchedCourses.filter(isLibraryCourseDeletable),
    [searchedCourses],
  )

  const selectedCourses = useMemo(
    () => courses.filter((c) => selectedIds.has(c.id)),
    [courses, selectedIds],
  )

  const selectedDeletableCount = useMemo(
    () => selectedCourses.filter(isLibraryCourseDeletable).length,
    [selectedCourses],
  )

  const selectedPublishedCount = selectedCourses.length - selectedDeletableCount

  const toggleCourseSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const clearSelection = useCallback(() => setSelectedIds(new Set()), [])

  const selectAllInView = useCallback(() => {
    setSelectedIds(new Set(selectableInView.map((c) => c.id)))
  }, [selectableInView])

  const selectedInViewCount = useMemo(
    () => searchedCourses.filter((c) => selectedIds.has(c.id)).length,
    [searchedCourses, selectedIds],
  )

  const STATUS_PILLS: { key: typeof statusScope; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Drafts' },
    { key: 'published', label: 'Live' },
  ]
  const sectionTitle =
    libraryCourseView === 'catalog'
      ? 'Programs & paths'
      : libraryCourseView === 'published'
        ? 'Live courses'
        : libraryCourseView === 'draft'
          ? 'Draft courses'
          : 'Archived courses'

  const sectionBlurb =
    libraryCourseView === 'catalog' ? (
      <p className="mt-1.5 max-w-[62ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        A <span className="font-semibold text-[color:var(--t1)]">program</span> is the container (e.g. “New hire week 1”).
        These are your live <span className="font-semibold text-[color:var(--t1)]">training courses</span> — open one to
        edit modules, or use Team to assign reps.
      </p>
    ) : libraryCourseView === 'published' ? (
      <p className="mt-1.5 max-w-[62ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Courses that are live and available for assignment.
      </p>
    ) : libraryCourseView === 'draft' ? (
      <p className="mt-1.5 max-w-[62ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Courses still in draft. Empty placeholder rows can be shown with “Show shells” when present.
      </p>
    ) : (
      <p className="mt-1.5 max-w-[62ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Programs that have been archived.
      </p>
    )

  return (
    <div
      className={cn(
        'flex flex-col gap-4',
        selectedIds.size > 0 ? 'pb-16' : 'pb-2',
      )}
    >

      {deleteError ? (
        <p
          className="rounded-lg border px-3 py-2 text-sn-sm font-medium"
          style={{ borderColor: 'var(--line2)', background: 'var(--rt)', color: 'var(--r)' }}
          role="alert"
        >
          {deleteError}
        </p>
      ) : null}

      {/* CATALOG FILTERS */}
      {courses.length > 0 && libraryCourseView === 'catalog' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <LibraryCourseSearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              className="w-full lg:max-w-sm lg:flex-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              {STATUS_PILLS.map((p) => {
                const on = statusScope === p.key
                return (
                  <button
                    key={p.key}
                    type="button"
                    className={`inline-flex shrink-0 items-center justify-center rounded-xl px-3.5 py-2 text-sn-sm font-medium transition-all ${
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

          {hiddenShellCount > 0 ? (
            <div className="flex max-w-fit flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 shadow-sm">
              <p className="text-sn-sm leading-snug text-[color:var(--t2)]">
                {showEmptyShells
                  ? `Showing all courses including ${hiddenShellCount} empty draft shell${hiddenShellCount === 1 ? '' : 's'}.`
                  : `${hiddenShellCount} empty “Untitled” draft${hiddenShellCount === 1 ? '' : 's'} hidden to keep programs list clean.`}
              </p>
              <button
                type="button"
                className="shrink-0 rounded-lg text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:underline"
                onClick={() => setShowEmptyShells((v) => !v)}
              >
                {showEmptyShells ? 'Hide shells' : 'Show shells'}
              </button>
            </div>
          ) : null}
        </div>
      ) : courses.length > 0 && libraryCourseView === 'draft' && hiddenShellCount > 0 ? (
        <div className="flex max-w-fit flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 shadow-sm">
          <p className="text-sn-sm leading-snug text-[color:var(--t2)]">
            {showEmptyShells
              ? `Showing all drafts including ${hiddenShellCount} empty shell${hiddenShellCount === 1 ? '' : 's'}.`
              : `${hiddenShellCount} empty placeholder draft${hiddenShellCount === 1 ? '' : 's'} hidden.`}
          </p>
          <button
            type="button"
            className="shrink-0 rounded-lg text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:underline"
            onClick={() => setShowEmptyShells((v) => !v)}
          >
            {showEmptyShells ? 'Hide shells' : 'Show shells'}
          </button>
        </div>
      ) : null}

      {courses.length > 0 && libraryCourseView !== 'catalog' ? (
        <LibraryCourseSearchInput value={searchQuery} onChange={setSearchQuery} className="max-w-sm" />
      ) : null}

      {courses.length > 0 ? (
        <LibraryCourseListToolbar
          showResultsCount={visibleCourses.length > 0}
          totalInView={visibleCourses.length}
          filteredCount={searchedCourses.length}
          selectedCount={selectedCourses.length}
          selectableCount={selectableInView.length}
          allInViewSelected={
            selectableInView.length > 0 && selectedInViewCount === selectableInView.length
          }
          onSelectAll={selectAllInView}
          onClearSelection={clearSelection}
          audienceScope={audienceScope}
          onAudienceScopeChange={setAudienceScope}
          audienceCounts={audienceCounts}
        />
      ) : null}

      {duplicateTitleNames.length > 0 ? (
        <div
          className="flex gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 shadow-sm"
          role="status"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden
          />
          <div className="min-w-0 text-sn-sm leading-snug text-[color:var(--t2)]">
            <p className="font-semibold text-[color:var(--t1)]">Duplicate course names</p>
            <p className="mt-1">
              {duplicateTitleNames.length === 1 ? (
                <>
                  Multiple courses are named{' '}
                  <span className="font-medium text-[color:var(--t1)]">
                    &ldquo;{duplicateTitleNames[0]}&rdquo;
                  </span>
                  . These are often left over from interrupted generation. New runs reuse the
                  existing draft; delete extras you are not using.
                </>
              ) : (
                <>
                  Several course names appear more than once (
                  {duplicateTitleNames.map((name) => `“${name}”`).join(', ')}). These are often
                  left over from interrupted generation. New runs reuse the existing draft; delete
                  extras you are not using.
                </>
              )}
            </p>
          </div>
        </div>
      ) : null}

      {/* LOADING / EMPTY / GRID — keep the grid if we already have courses (soft nav). */}
      {coursesLoading && courses.length === 0 ? (
        <div className="flex min-h-[min(420px,70dvh)] flex-1 items-center justify-center py-12" aria-busy="true">
          <RouteMorphLoading label="Loading courses" variant="embedded" />
        </div>
      ) : courses.length === 0 ? (
        <LibraryCreateCourseEmptyState />
      ) : courses.length > 0 &&
        libraryCourseView === 'catalog' &&
        coursesForBrowse.length === 0 &&
        !showEmptyShells &&
        hiddenShellCount > 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/30 px-6 py-14 text-center shadow-sm">
          <h3 className="text-sn-md font-bold text-[color:var(--t1)]">Only empty draft shells in the database</h3>
          <p className="mx-auto mt-2.5 max-w-[54ch] text-sn-base leading-relaxed text-[color:var(--t2)]">
            We hide draft courses that still use the default “Untitled” name and have no modules. Your course should appear once it has a title and content.
          </p>
          <Button type="button" variant="outline" className="mt-6 rounded-lg font-medium shadow-sm" onClick={() => setShowEmptyShells(true)}>
            Show {hiddenShellCount} hidden shell{hiddenShellCount === 1 ? '' : 's'}
          </Button>
        </div>
      ) : visibleCourses.length > 0 && searchedCourses.length === 0 ? (
        <LibraryCoursesEmptyPanel
          title="No courses match your search"
          description={`${visibleCourses.length} course${visibleCourses.length === 1 ? '' : 's'} in this view — try another term or reset search.`}
          actionLabel="Clear search"
          onAction={() => setSearchQuery('')}
        />
      ) : visibleCourses.length === 0 ? (
        <LibraryCoursesEmptyPanel
          title={
            audienceScope === 'all' && coursesForBrowse.length === 0
              ? libraryCourseView === 'published'
                ? 'No live courses yet'
                : libraryCourseView === 'draft'
                  ? 'No draft courses'
                  : libraryCourseView === 'archived'
                    ? 'No archived courses'
                    : 'No courses yet'
              : 'No courses match your filters'
          }
          description={
            audienceScope === 'all' && coursesForBrowse.length === 0
              ? libraryCourseView === 'catalog'
                ? 'Create a program or change status filters above.'
                : 'Publish a course from the Courses tab, or switch tabs.'
              : `${coursesForBrowse.length} course${coursesForBrowse.length === 1 ? '' : 's'} in this tab are hidden by your current filters.`
          }
          actionLabel={hasActiveFilters ? 'Reset filters' : undefined}
          onAction={hasActiveFilters ? clearAllFilters : undefined}
        />
      ) : (
        /* COURSE GRID */
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {searchedCourses.map((c) => {
            const isHatch = c.course_source === 'hatch'
            const showMockAttach = !isHatch
            const moduleOutline = resolveLibraryCourseModuleOutline(c)
            const modCount = resolveLibraryCourseModuleCount(c)
            const plannedOutline = courseOutlineIsPlanned(c)

            if (isHatch) {
              return (
                <li key={c.id} className="min-w-0 list-none">
                  <LibraryCourseGridCard
                    course={c}
                    moduleCount={modCount}
                    moduleOutline={moduleOutline}
                    outlineIsPlanned={plannedOutline}
                    variant={canManageLibrary ? 'admin' : 'rep'}
                    hasDuplicateTitle={duplicateCourseIds.has(c.id)}
                    onRequestAssign={canManageLibrary ? () => setEnrollCourse(c) : undefined}
                    onRequestDelete={canManageLibrary ? () => setCourseToDelete(c) : undefined}
                    onRequestRestore={
                      canManageLibrary && c.status === 'archived'
                        ? () => void restoreCourse(c)
                        : undefined
                    }
                    restoring={restoringCourseId === c.id}
                    selected={canManageLibrary ? selectedIds.has(c.id) : false}
                    onToggleSelect={canManageLibrary ? () => toggleCourseSelect(c.id) : undefined}
                    selectionDisabled={!isLibraryCourseDeletable(c)}
                    selectionDisabledReason="Live courses must be unpublished before deleting"
                  />
                </li>
              )
            }

            const audLabel = libraryAudienceReviewLabel(c.library_audience)
            const audTag = c.library_audience?.trim()

            return (
              <li
                key={c.id}
                className="list-none rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 shadow-sm transition-shadow hover:shadow-md sm:flex sm:items-start sm:justify-between sm:gap-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t3)]">
                      {c.status}
                    </span>
                    {audLabel && audTag ? (
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-sn-xs font-bold uppercase tracking-wider ${audienceBadgeClass(audTag)}`}
                      >
                        {audLabel}
                      </span>
                    ) : null}
                  </div>
                  <h4 className="mt-2 text-sn-md font-bold text-[color:var(--t1)]">{c.title}</h4>
                  {c.description ? (
                    <p className="mt-1.5 line-clamp-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                      {c.description}
                    </p>
                  ) : null}
                  
                  <div className="mt-4 border-t border-[color:var(--line)] pt-3">
                    <p className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t2)]">
                      <Layers className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                      {c.module_ids.length} course{c.module_ids.length === 1 ? '' : 's'} included
                    </p>
                    {c.module_ids.length > 0 ? (
                      <ol className="marker:text-[color:var(--t3)] mt-3 list-decimal space-y-1.5 pl-6 text-sn-sm text-[color:var(--t2)]">
                        {c.module_ids.map((mid) => (
                          <li key={mid}>
                            <Link
                              href={libraryCourseDetailHref(c.id, { moduleId: mid })}
                              className="font-medium text-[color:var(--blue)] hover:underline"
                            >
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
                          <p className="px-2 pb-1.5 pt-1 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                            Pick a course
                          </p>
                          <ul className="max-h-48 overflow-y-auto pr-1">
                            {unassignedModules.map((m) => (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="w-full rounded-md px-2.5 py-2 text-left text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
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
            showToast('Course assigned successfully.', 'success')
            dispatchHatchEnrollmentsChanged()
            void queryClient.invalidateQueries({ queryKey: teamMembersQueryKey })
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
            setDeleteError(null)
            setSelectedIds((prev) => {
              const next = new Set(prev)
              next.delete(removedId)
              return next
            })
            applyCourseRemoval([removedId])
            void refresh()
          }}
          onFailed={(message) => {
            setDeleteError(message)
            void refresh()
          }}
        />
      ) : null}

      <LibraryBulkActionBar
        selectedCount={selectedCourses.length}
        deletableCount={selectedDeletableCount}
        publishedSkippedCount={selectedPublishedCount}
        onClear={clearSelection}
        onDelete={() => setBulkDeleteOpen(true)}
      />

      {bulkDeleteOpen ? (
        <BulkDeleteCoursesModal
          courses={selectedCourses}
          onClose={() => setBulkDeleteOpen(false)}
          onConfirmed={(removedIds) => {
            setBulkDeleteOpen(false)
            setSelectedIds((prev) => {
              const next = new Set(prev)
              for (const id of removedIds) next.delete(id)
              return next
            })
            applyCourseRemoval(removedIds)
            void refresh()
          }}
        />
      ) : null}

      <Toast toast={toast} />
    </div>
  )
}