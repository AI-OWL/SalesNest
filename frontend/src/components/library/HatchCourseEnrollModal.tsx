'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Loader2, Search, Users, X } from 'lucide-react'
import type { AssignedRep } from '@/types/module'
import { cn } from '@/lib/utils'
import { postHatchCourseEnroll } from '@/features/hatch-admin/api'
import { getTeamMembers } from '@/features/settings/api'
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
  /** When set, used instead of `/api/reps` mock list. */
  assignableReps?: AssignedRep[]
  /** When set, manager can pick which course to assign (e.g. from Team tab). */
  courseOptions?: HatchCourseEnrollOption[]
  /** Preferred course when `courseOptions` is provided. */
  initialCourseId?: string
}

function initialsFromName(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
  return (parts[0] ?? 'R').slice(0, 2).toUpperCase()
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
  const [loading, setLoading] = useState(false)
  const [allReps, setAllReps] = useState<AssignedRep[]>([])
  const [mounted, setMounted] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const [lastResults, setLastResults] = useState<
    { profile_id: string; outcome: string; detail?: string | null }[] | null
  >(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    setSelectedCourseId(pickCourseId())
  }, [pickCourseId])

  const initialProfileIdsKey = JSON.stringify(initialProfileIds)

  useEffect(() => {
    const ids = initialProfileIdsKey ? (JSON.parse(initialProfileIdsKey) as string[]) : []
    setSelectedRepIds(ids)
  }, [courseId, initialProfileIdsKey])

  const activeCourseId = courseOptions?.length ? selectedCourseId : courseId
  const activeCourseTitle =
    courseOptions?.find((c) => c.id === activeCourseId)?.title ?? courseTitle

  useEffect(() => {
    if (assignableReps?.length) {
      setAllReps(assignableReps)
      return
    }
    let cancelled = false
    void (async () => {
      const res = await getTeamMembers()
      if (cancelled) return
      if (!res.error && res.data?.members?.length) {
        const rows: AssignedRep[] = res.data.members
          .filter((m) => m.status !== 'inactive')
          .map((m) => ({
            id: m.id,
            name: m.full_name?.trim() || m.email,
            initials: initialsFromName(m.full_name || m.email),
            completion_pct: 0,
          }))
        setAllReps(rows)
        return
      }
      const legacy = await fetch('/api/reps')
      if (!legacy.ok || cancelled) return
      const data = (await legacy.json()) as AssignedRep[]
      if (!cancelled) setAllReps(data)
    })()
    return () => {
      cancelled = true
    }
  }, [assignableReps])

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

  const filtered = allReps.filter((r) => r.name.toLowerCase().includes(searchRep.trim().toLowerCase()))

  const submit = useCallback(async () => {
    if (selectedRepIds.length === 0) return
    setLoading(true)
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
          ? `Updated ${enrolled} learner${enrolled === 1 ? '' : 's'}; ${skipped} skipped (see below).`
          : `Enrolled ${enrolled} learner${enrolled === 1 ? '' : 's'}.`,
      )
      onEnrolled?.()
    } finally {
      setLoading(false)
    }
  }, [activeCourseId, onEnrolled, selectedRepIds])

  const assignLabel =
    selectedRepIds.length === 0
      ? 'Select people'
      : selectedRepIds.length === 1
        ? 'Enroll 1 person'
        : `Enroll ${selectedRepIds.length} people`

  if (!mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center bg-[color:rgba(8,8,10,0.72)] p-4 backdrop-blur-[6px] sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        className={cn(
          'flex w-full max-w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[var(--r-xl)]',
          'border border-[color:rgba(255,255,255,0.14)] bg-[color:var(--s2)] shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_24px_64px_-12px_rgba(0,0,0,0.65)]',
          'max-h-[min(90vh,720px)] text-left sm:max-w-[min(40rem,calc(100vw-2rem))]',
        )}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hatch-enroll-modal-title"
      >
        <span id="hatch-enroll-sr-hint" className="sr-only">
          Choosing enroll may replace another in-progress Hatch course for that learner so this course becomes active.
        </span>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="hatch-enroll-modal-title" className="text-[17px] font-bold tracking-tight text-[color:var(--t1)]">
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
                    className="h-10 w-full border-[color:rgba(255,255,255,0.14)] bg-[color:var(--s2)] text-[14px] font-medium text-[color:var(--t1)]"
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
              <p className="mt-1 truncate text-[14px] font-medium text-[color:var(--t1)]/85" title={activeCourseTitle}>
                {activeCourseTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="flex size-9 shrink-0 items-center justify-center rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.12)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-[color:rgba(255,255,255,0.18)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 bg-[color:var(--s1)] px-5 py-4 sm:px-6">
          <label htmlFor="hatch-enroll-search" className="sr-only">
            Search team
          </label>
          <div className="flex h-11 w-full shrink-0 items-center gap-2.5 rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.14)] bg-[color:var(--s3)] px-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors focus-within:border-[color:var(--blue)] focus-within:ring-2 focus-within:ring-[color:rgba(79,142,247,0.25)]">
            <Search className="size-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
            <input
              id="hatch-enroll-search"
              value={searchRep}
              onChange={(e) => setSearchRep(e.target.value)}
              placeholder="Search team…"
              className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)]"
            />
          </div>

          <ul
            className="sn-scrollbar-none min-h-[200px] flex-1 space-y-0.5 overflow-y-auto rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.12)] bg-[color:var(--s3)] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:min-h-[240px]"
            role="list"
            aria-label="Team members"
          >
            {filtered.length === 0 ? (
              <li className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
                <span className="flex size-11 items-center justify-center rounded-full bg-[color:var(--s4)] text-[color:var(--t2)]">
                  <Users className="size-5" aria-hidden />
                </span>
                <span className="text-[14px] font-medium text-[color:var(--t1)]">
                  {allReps.length === 0 ? 'No teammates loaded' : 'No one matches that search'}
                </span>
                <span className="max-w-[260px] text-[13px] leading-snug text-[color:var(--t2)]">
                  {allReps.length === 0
                    ? 'Check your connection or try again in a moment.'
                    : 'Clear the search box or try a different name.'}
                </span>
              </li>
            ) : (
              filtered.map((r) => {
                const sel = selectedRepIds.includes(r.id)
                return (
                  <li key={r.id} role="listitem">
                    <button
                      type="button"
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-[var(--r-md)] px-2.5 py-2.5 text-left transition-colors',
                        sel
                          ? 'bg-[color:var(--bt)] ring-1 ring-[color:rgba(79,142,247,0.45)]'
                          : 'hover:bg-[color:var(--s4)]',
                      )}
                      aria-pressed={sel}
                      onClick={() => toggle(r.id)}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s2)] text-[10px] font-bold text-[color:var(--blue)]">
                        {r.initials}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[color:var(--t1)]">{r.name}</span>
                      <span
                        className={cn(
                          'flex size-[18px] shrink-0 items-center justify-center rounded border-[1.5px]',
                          sel
                            ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                            : 'border-[color:rgba(255,255,255,0.22)] bg-[color:var(--s2)]',
                        )}
                        aria-hidden
                      >
                        {sel ? (
                          <svg width="10" height="8" viewBox="0 0 10 8" fill="none" aria-hidden>
                            <path d="M1 4l2.5 2.5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })
            )}
          </ul>

          {summary ? (
            <p className="shrink-0 text-[13px] leading-relaxed text-[color:var(--t2)]">{summary}</p>
          ) : null}
          {lastResults && lastResults.some((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated') ? (
            <ul className="max-h-20 shrink-0 space-y-0.5 overflow-y-auto text-[12px] leading-snug text-[color:var(--t2)]">
              {lastResults
                .filter((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated')
                .map((r) => (
                  <li key={r.profile_id}>
                    <span className="font-mono text-[11px] text-[color:var(--t3)]">{r.profile_id.slice(0, 8)}…</span> —{' '}
                    {r.outcome}
                    {r.detail ? `: ${r.detail}` : ''}
                  </li>
                ))}
            </ul>
          ) : null}
        </div>

        <footer className="shrink-0 space-y-3 border-t border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] px-5 py-4 sm:px-6">
          <button
            type="button"
            disabled={selectedRepIds.length === 0 || loading}
            aria-describedby="hatch-enroll-sr-hint"
            className="w-full rounded-[var(--r-lg)] bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_8px_20px_-8px_rgba(79,142,247,0.45)] transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:shadow-none disabled:opacity-40"
            onClick={() => void submit()}
          >
            {loading ? <Loader2 className="mx-auto size-4 animate-spin text-white" aria-hidden /> : assignLabel}
          </button>
          <p className="text-center text-[12px] text-[color:var(--t2)] sm:text-left">
            <Link
              href="/team/invite"
              className="font-medium text-[color:var(--blue)] underline-offset-2 hover:text-[color:var(--blue-h)] hover:underline"
            >
              Email invites
            </Link>
            <span className="px-1.5 text-[color:rgba(255,255,255,0.25)]">·</span>
            <Link
              href="/hatch/admin/team"
              className="font-medium text-[color:var(--blue)] underline-offset-2 hover:text-[color:var(--blue-h)] hover:underline"
            >
              Team roster
            </Link>
          </p>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
