'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import type { AssignedRep } from '@/types/module'
import { cn } from '@/lib/utils'
import { postHatchCourseEnroll } from '@/features/hatch-admin/api'

type HatchCourseEnrollModalProps = {
  courseId: string
  courseTitle: string
  onClose: () => void
  onEnrolled?: () => void
}

const OVERLAY_BLUR = 'blur(48px) saturate(0.45)'

export function HatchCourseEnrollModal({ courseId, courseTitle, onClose, onEnrolled }: HatchCourseEnrollModalProps) {
  const [selectedRepIds, setSelectedRepIds] = useState<string[]>([])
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
    let cancelled = false
    void (async () => {
      const res = await fetch('/api/reps')
      if (!res.ok || cancelled) return
      const data = (await res.json()) as AssignedRep[]
      if (!cancelled) setAllReps(data)
    })()
    return () => {
      cancelled = true
    }
  }, [])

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
      const res = await postHatchCourseEnroll(courseId, selectedRepIds)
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
          : `Enrolled ${enrolled} learner${enrolled === 1 ? '' : 's'} in this Hatch course.`,
      )
      onEnrolled?.()
    } finally {
      setLoading(false)
    }
  }, [courseId, onEnrolled, selectedRepIds])

  const assignLabel =
    selectedRepIds.length === 0
      ? 'Select team members'
      : selectedRepIds.length === 1
        ? 'Enroll 1 learner'
        : `Enroll ${selectedRepIds.length} learners`

  if (!mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 isolate z-[500] flex items-center justify-center bg-black/72 p-4"
      style={{
        WebkitBackdropFilter: OVERLAY_BLUR,
        backdropFilter: OVERLAY_BLUR,
      }}
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        className="w-full max-w-2xl overflow-hidden rounded-xl border text-left text-foreground shadow-2xl"
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hatch-enroll-modal-title"
      >
        <header className="flex items-start justify-between border-b border-[color:var(--sn-border)] px-[18px] py-4">
          <div className="pr-6">
            <h2 id="hatch-enroll-modal-title" className="text-sm font-semibold tracking-tight">
              Assign Hatch course
            </h2>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              <span className="font-medium text-foreground/90">&ldquo;{courseTitle}&rdquo;</span> — enrollments are stored
              per learner and this course (same course your reps open in Hatch Learn).
            </p>
          </div>
          <button
            type="button"
            className="inline-flex size-[22px] items-center justify-center rounded-md border border-[color:var(--sn-border-md)] text-muted-foreground transition-colors hover:bg-[color:var(--sn-bg-hover)] hover:text-foreground"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className="px-[18px] py-[14px]">
          <p className="mb-3 text-[11px] text-muted-foreground">
            If someone is already mid-flight on a different Hatch course, their other in-progress enrollment is marked
            graduated so this course becomes their active program (same rules as admin self-test enroll).
          </p>
          <div className="mb-[10px] flex h-[34px] w-full items-center gap-2 rounded-lg border border-[color:var(--sn-border-md)] bg-[color:var(--sn-bg-elevated)] px-3">
            <input
              value={searchRep}
              onChange={(e) => setSearchRep(e.target.value)}
              placeholder="Search team…"
              className="min-w-0 flex-1 border-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-[min(50vh,360px)] space-y-1 overflow-y-auto" role="list">
            {filtered.map((r) => {
              const sel = selectedRepIds.includes(r.id)
              return (
                <li key={r.id} role="listitem">
                  <button
                    type="button"
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-[10px] rounded-lg px-[10px] py-2 text-left transition-colors',
                      sel
                        ? 'bg-[color:var(--pri-08)] ring-1 ring-[color:var(--pri-bdr)]'
                        : 'hover:bg-[color:var(--sn-bg-hover)]',
                    )}
                    aria-pressed={sel}
                    onClick={() => toggle(r.id)}
                  >
                    <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[color:var(--sn-bg-elevated)] text-[10px] font-bold text-[color:var(--pri)]">
                      {r.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium">{r.name}</span>
                      <span className="block text-[10px] text-muted-foreground">{r.completion_pct}% Lab complete</span>
                    </span>
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded border-[1.5px]',
                        sel
                          ? 'border-[color:var(--pri)] bg-[color:var(--pri)] text-white'
                          : 'border-[color:var(--sn-border-md)] bg-transparent',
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
            })}
          </ul>

          {summary ? <p className="mt-3 text-[12px] text-muted-foreground">{summary}</p> : null}
          {lastResults && lastResults.some((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated') ? (
            <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
              {lastResults
                .filter((x) => x.outcome !== 'enrolled' && x.outcome !== 'reactivated')
                .map((r) => (
                  <li key={r.profile_id}>
                    <span className="font-mono text-[10px]">{r.profile_id.slice(0, 8)}…</span> — {r.outcome}
                    {r.detail ? `: ${r.detail}` : ''}
                  </li>
                ))}
            </ul>
          ) : null}

          <p className="mt-3 text-[11px] text-muted-foreground">
            Need email invites?{' '}
            <Link href="/hatch/admin/invite" className="font-medium text-primary underline-offset-4 hover:underline">
              Hatch invite
            </Link>{' '}
            ·{' '}
            <Link href="/hatch/admin/team" className="font-medium text-primary underline-offset-4 hover:underline">
              Team roster
            </Link>
          </p>
        </div>
        <div className="flex gap-2 border-t border-[color:var(--sn-border)] px-[18px] py-3">
          <button
            type="button"
            className="flex-1 rounded-lg border border-[color:var(--sn-border-md)] bg-transparent py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-[color:var(--sn-bg-hover)] hover:text-foreground"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="button"
            disabled={selectedRepIds.length === 0 || loading}
            className="flex-1 rounded-lg border-0 bg-[color:var(--pri)] py-2 text-xs font-semibold text-white transition-colors hover:bg-[color:var(--pri-dark)] disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => void submit()}
          >
            {loading ? <Loader2 className="mx-auto size-4 animate-spin" aria-hidden /> : assignLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
