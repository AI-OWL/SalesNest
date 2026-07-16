'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { CheckCircle2, Loader2, Search, X } from 'lucide-react'
import type { AssignedRep } from '@/types/module'
import { cn } from '@/lib/utils'
import { postHatchCourseEnroll } from '@/features/hatch-admin/api'
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation'
import { useAssignableReps } from '@/features/team/hooks/useAssignableReps'
import { CourseAssignEmptyState } from '@/components/library/course-assign/CourseAssignEmptyState'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type HatchCourseEnrollOption = { id: string; title: string }

const EMPTY_PROFILE_IDS: string[] = []

type HatchCourseEnrollModalProps = {
  courseId: string
  courseTitle: string
  onClose: () => void
  onEnrolled?: () => void
  initialProfileIds?: string[]
  /** When set, used instead of fetching team members. */
  assignableReps?: AssignedRep[]
  courseOptions?: HatchCourseEnrollOption[]
  initialCourseId?: string
}

export function HatchCourseEnrollModal({
  courseId,
  courseTitle,
  onClose,
  onEnrolled,
  initialProfileIds = EMPTY_PROFILE_IDS,
  assignableReps,
  courseOptions,
  initialCourseId,
}: HatchCourseEnrollModalProps) {
  const pickCourseId = useCallback(() => {
    if (!courseOptions?.length) return courseId
    const preferred = initialCourseId?.trim()
    if (preferred && courseOptions.some((c) => c.id === preferred)) return preferred
    return courseOptions[0]!.id
  }, [courseId, courseOptions, initialCourseId])

  const [selectedCourseId, setSelectedCourseId] = useState(pickCourseId)
  const [selectedRepIds, setSelectedRepIds] = useState<string[]>(() => [...initialProfileIds])
  const [searchRep, setSearchRep] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const [lastResults, setLastResults] = useState<
    { profile_id: string; outcome: string; detail?: string | null }[] | null
  >(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const { reps: allReps, loading, error, pendingInviteCount, refresh } = useAssignableReps(
    assignableReps,
  )

  useEffect(() => setMounted(true), [])

  // Pull a fresh roster once when the modal opens (not on every refresh identity change).
  const didRefreshOnOpen = useRef(false)
  useEffect(() => {
    if (assignableReps?.length) return
    if (didRefreshOnOpen.current) return
    didRefreshOnOpen.current = true
    void refresh()
  }, [assignableReps?.length, refresh])

  useEffect(() => {
    setSelectedCourseId(pickCourseId())
  }, [pickCourseId])

  const initialProfileIdsKey = JSON.stringify(initialProfileIds)

  useEffect(() => {
    const ids = initialProfileIdsKey ? (JSON.parse(initialProfileIdsKey) as string[]) : []
    setSelectedRepIds(ids)
    setSummary(null)
    setLastResults(null)
  }, [courseId, initialProfileIdsKey])

  const activeCourseId = courseOptions?.length ? selectedCourseId : courseId
  const activeCourseTitle =
    courseOptions?.find((c) => c.id === activeCourseId)?.title ?? courseTitle

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => {
      panelRef.current
        ?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
        ?.focus()
    }, 0)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
    }
  }, [onClose])

  const toggle = (id: string) => {
    setSelectedRepIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const query = searchRep.trim().toLowerCase()
  const filtered = query
    ? allReps.filter((rep) => rep.name.toLowerCase().includes(query))
    : allReps

  const submit = useCallback(async () => {
    if (selectedRepIds.length === 0) return
    setSubmitting(true)
    setSummary(null)
    setLastResults(null)
    try {
      const res = await postHatchCourseEnroll(activeCourseId, selectedRepIds)
      if (res.error || !res.data) {
        setSummary(res.error || 'Enrollment failed')
        return
      }
      const { results } = res.data
      setLastResults(results)
      const enrolled = results.filter((r) => r.outcome === 'enrolled' || r.outcome === 'reactivated').length
      const skipped = results.length - enrolled
      setSummary(
        skipped > 0
          ? `Assigned ${enrolled} learner${enrolled === 1 ? '' : 's'}; ${skipped} skipped (see below).`
          : `Successfully assigned to ${enrolled} learner${enrolled === 1 ? '' : 's'}.`,
      )
      if (enrolled > 0) {
        setSelectedRepIds([])
        dispatchHatchEnrollmentsChanged()
      }
      onEnrolled?.()
    } finally {
      setSubmitting(false)
    }
  }, [activeCourseId, onEnrolled, selectedRepIds])

  const assignLabel =
    selectedRepIds.length === 0
      ? 'Select people'
      : selectedRepIds.length === 1
        ? 'Assign to 1 person'
        : `Assign to ${selectedRepIds.length} people`

  const listVariant = loading
    ? 'loading'
    : error
      ? 'error'
      : allReps.length === 0
        ? 'empty'
        : filtered.length === 0
          ? 'search'
          : null

  if (!mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        className={cn(
          'flex w-full max-w-lg flex-col overflow-hidden rounded-2xl',
          'border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[var(--shadow-modal)]',
          'max-h-[min(88vh,680px)] text-left',
        )}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hatch-enroll-modal-title"
      >
        <span id="hatch-enroll-sr-hint" className="sr-only">
          Assigning may replace another in-progress course for that learner.
        </span>

        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="hatch-enroll-modal-title" className="text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
              Assign course
            </h2>
            {courseOptions && courseOptions.length > 1 ? (
              <div className="mt-2">
                <label htmlFor="hatch-enroll-course" className="sr-only">
                  Course to assign
                </label>
                <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
                  <SelectTrigger
                    id="hatch-enroll-course"
                    className="h-10 w-full border-[color:var(--line2)] bg-[color:var(--s3)] text-[14px] font-medium text-[color:var(--t1)]"
                  >
                    <SelectValue placeholder="Select a course…" />
                  </SelectTrigger>
                  <SelectContent>
                    {courseOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <p className="mt-0.5 truncate text-[14px] text-[color:var(--t2)]" title={activeCourseTitle}>
                {activeCourseTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4 sm:px-6">
          {allReps.length > 0 ? (
            <div className="relative">
              <label htmlFor="hatch-enroll-search" className="sr-only">
                Search team
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <input
                id="hatch-enroll-search"
                value={searchRep}
                onChange={(e) => setSearchRep(e.target.value)}
                placeholder="Search by name…"
                className="h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] pl-9 pr-3 text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]"
              />
            </div>
          ) : null}

          <div
            className="sn-scrollbar-none min-h-[220px] flex-1 overflow-y-auto rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]"
            role="list"
            aria-label="Team members"
          >
            {listVariant ? (
              <CourseAssignEmptyState
                variant={listVariant}
                pendingInviteCount={pendingInviteCount}
                onRetry={() => void refresh()}
              />
            ) : (
              <ul className="divide-y divide-[color:var(--line2)]">
                {filtered.map((rep) => {
                  const selected = selectedRepIds.includes(rep.id)
                  return (
                    <li key={rep.id} role="listitem">
                      <button
                        type="button"
                        className={cn(
                          'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',
                          selected ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))]' : 'hover:bg-[color:var(--s4)]',
                        )}
                        aria-pressed={selected}
                        onClick={() => toggle(rep.id)}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[11px] font-semibold text-[color:var(--blue)]">
                          {rep.initials}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[color:var(--t1)]">
                          {rep.name}
                        </span>
                        <span
                          className={cn(
                            'flex size-[18px] shrink-0 items-center justify-center rounded border',
                            selected
                              ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-[color:var(--color-primary-text)]'
                              : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
                          )}
                          aria-hidden
                        >
                          {selected ? (
                            <svg width="10" height="8" viewBox="0 0 10 8" fill="none" aria-hidden>
                              <path d="M1 4l2.5 2.5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {summary ? (
            <div
              role="status"
              className={cn(
                'flex shrink-0 items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed',
                summary.toLowerCase().includes('fail')
                  ? 'border-[color:color-mix(in_oklab,var(--r)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_10%,var(--s3))] text-[color:var(--t1)]'
                  : 'border-[color:color-mix(in_oklab,var(--g)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_10%,var(--s3))] text-[color:var(--t1)]',
              )}
            >
              {!summary.toLowerCase().includes('fail') ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
              ) : null}
              <p>{summary}</p>
            </div>
          ) : null}
          {lastResults && lastResults.some((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated') ? (
            <ul className="max-h-20 shrink-0 space-y-0.5 overflow-y-auto text-[12px] leading-snug text-[color:var(--t2)]">
              {lastResults
                .filter((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated')
                .map((r) => (
                  <li key={r.profile_id}>
                    {r.outcome}
                    {r.detail ? `: ${r.detail}` : ''}
                  </li>
                ))}
            </ul>
          ) : null}
        </div>

        <footer className="shrink-0 space-y-2 border-t border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <button
            type="button"
            disabled={selectedRepIds.length === 0 || submitting || allReps.length === 0}
            aria-describedby="hatch-enroll-sr-hint"
            className="w-full rounded-lg bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-[color:var(--color-primary-text)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => void submit()}
          >
            {submitting ? <Loader2 className="mx-auto size-4 animate-spin" aria-hidden /> : assignLabel}
          </button>
          {allReps.length === 0 ? (
            <p className="text-center text-[12px] text-[color:var(--t2)]">
              Need help?{' '}
              <Link href="/team" className="font-medium text-[color:var(--blue)] hover:underline">
                View team
              </Link>
            </p>
          ) : null}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
