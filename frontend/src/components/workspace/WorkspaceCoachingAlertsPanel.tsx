'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, BookOpen, Check, ChevronRight, Loader2, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  approveCoachingAlert,
  dismissCoachingAlert,
  generateCourseFromAlert,
  listCoachingAlerts,
  type CoachingAlert,
} from '@/features/workspace/coachingAlertsApi'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatActivityAgo } from '@/components/ui/activity-notice-card'
import { cn } from '@/lib/utils'
import { useLibraryCourseJobPoll } from '@/lib/library/useLibraryCourseJobPoll'
import type { LibraryCourseJobStatusWire } from '@/types/companyDna'

type ActiveJob = {
  alertId: string
  alertTitle: string
  jobId: string
  courseId: string
  status: LibraryCourseJobStatusWire['status']
  progressPct: number
  stepLabel?: string | null
  error?: string | null
}

type AlertAction = 'approve' | 'dismiss' | 'generate'

const ACTION_BTN = 'h-9 rounded-lg px-4 text-sn-sm font-semibold'
const ALERTS_CACHE_TTL_MS = 5 * 60_000
const ALERTS_STORAGE_KEY = 'sn:coaching-alerts:v1'

let coachingAlertsCache: { at: number; alerts: CoachingAlert[] } | null = null
let coachingAlertsInflight: Promise<void> | null = null

function readAlertsStorage(): { at: number; alerts: CoachingAlert[] } | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(ALERTS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at: number; alerts: CoachingAlert[] }
    if (!parsed?.alerts || !Array.isArray(parsed.alerts)) return null
    return parsed
  } catch {
    return null
  }
}

function writeAlertsStorage(entry: { at: number; alerts: CoachingAlert[] }) {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(entry))
  } catch {
    /* quota */
  }
}

if (!coachingAlertsCache) {
  coachingAlertsCache = readAlertsStorage()
}

export function WorkspaceCoachingAlertsPanel({ className }: { className?: string }) {
  const { getToken } = useAuthStore()
  const [alerts, setAlerts] = useState<CoachingAlert[]>(() => coachingAlertsCache?.alerts ?? [])
  const [loading, setLoading] = useState(() => !coachingAlertsCache)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null)
  const [completedCourses, setCompletedCourses] = useState<
    Record<string, { courseId: string; title: string }>
  >({})
  const [openAlertId, setOpenAlertId] = useState<string | null>(null)

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (
      !opts?.force &&
      coachingAlertsCache &&
      Date.now() - coachingAlertsCache.at < ALERTS_CACHE_TTL_MS
    ) {
      setAlerts(coachingAlertsCache.alerts)
      setLoading(false)
      return
    }
    if (coachingAlertsInflight && !opts?.force) {
      await coachingAlertsInflight
      if (coachingAlertsCache) {
        setAlerts(coachingAlertsCache.alerts)
        setLoading(false)
      }
      return
    }
    const token = await getToken()
    if (!token) return
    setError(null)
    if (!coachingAlertsCache) setLoading(true)
    const run = (async () => {
      try {
        const res = await listCoachingAlerts({ token }, 'pending')
        const entry = { at: Date.now(), alerts: res.alerts }
        coachingAlertsCache = entry
        writeAlertsStorage(entry)
        setAlerts(res.alerts)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load alerts')
      } finally {
        setLoading(false)
      }
    })()
    coachingAlertsInflight = run.finally(() => {
      coachingAlertsInflight = null
    })
    await coachingAlertsInflight
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  useLibraryCourseJobPoll(
    activeJob?.jobId ?? null,
    Boolean(activeJob && (activeJob.status === 'queued' || activeJob.status === 'running')),
    useCallback((j: LibraryCourseJobStatusWire) => {
      setActiveJob((prev) =>
        prev
          ? {
              ...prev,
              status: j.status,
              progressPct: j.progress_pct ?? prev.progressPct,
              stepLabel: j.step_label,
            }
          : prev,
      )
    }, []),
    useCallback(
      (j: LibraryCourseJobStatusWire) => {
        if (!activeJob?.alertId || !j.course_id) return
        setCompletedCourses((prev) => ({
          ...prev,
          [activeJob.alertId]: { courseId: j.course_id!, title: activeJob.alertTitle },
        }))
        setActiveJob((prev) =>
          prev
            ? {
                ...prev,
                status: 'complete',
                progressPct: 100,
                courseId: j.course_id!,
              }
            : prev,
        )
      },
      [activeJob?.alertId, activeJob?.alertTitle],
    ),
    useCallback((message?: string) => {
      setActiveJob((prev) =>
        prev ? { ...prev, status: 'failed', error: message ?? 'Course generation failed' } : prev,
      )
    }, []),
  )

  const runAction = async (alert: CoachingAlert, action: AlertAction) => {
    const token = await getToken()
    if (!token) return
    setBusyId(alert.id)
    try {
      if (action === 'approve') await approveCoachingAlert(alert.id, { token })
      if (action === 'dismiss') await dismissCoachingAlert(alert.id, { token })
      if (action === 'generate') {
        const res = await generateCourseFromAlert(alert.id, { token })
        setActiveJob({
          alertId: alert.id,
          alertTitle: alert.title,
          jobId: res.job_id,
          courseId: res.course_id,
          status: 'queued',
          progressPct: 0,
        })
      }
      setOpenAlertId(null)
      await load({ force: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className={cn('flex items-center gap-2 px-1 text-sn-sm text-[color:var(--t2)]', className)}>
        <Loader2 className="size-4 animate-spin" />
        Loading coaching signals…
      </div>
    )
  }

  const showPanel = alerts.length > 0 || activeJob || Object.keys(completedCourses).length > 0
  if (!showPanel) {
    return null
  }

  const generating = activeJob?.status === 'queued' || activeJob?.status === 'running'
  const openAlert = alerts.find((a) => a.id === openAlertId) ?? null

  return (
    <section
      id="coaching-alerts"
      className={cn(
        'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
        className,
      )}
    >
      <header className="flex items-center gap-2.5 px-6 pb-2 pt-5">
        <AlertTriangle className="size-4 text-[color:var(--a)]" aria-hidden />
        <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">Needs attention</h3>
        {alerts.length ? (
          <span className="ml-auto rounded-full bg-[color:var(--s3)] px-2.5 py-0.5 text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
            {alerts.length}
          </span>
        ) : null}
      </header>

      {activeJob ? (
        <div className="mx-6 mt-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                {activeJob.status === 'complete'
                  ? 'Course ready'
                  : activeJob.status === 'failed'
                    ? 'Course could not be created'
                    : 'Creating course…'}
              </p>
              <p className="mt-0.5 truncate text-sn-xs text-[color:var(--t3)]">
                {activeJob.error ?? activeJob.alertTitle}
              </p>
            </div>
            {activeJob.status === 'complete' && activeJob.courseId ? (
              <Button variant="outline" className={ACTION_BTN} asChild>
                <Link href={`/library/courses/${activeJob.courseId}`}>Open course</Link>
              </Button>
            ) : generating ? (
              <span className="flex items-center gap-1.5 text-sn-xs tabular-nums text-[color:var(--t3)]">
                <Loader2 className="size-3.5 animate-spin" />
                {activeJob.progressPct > 0 ? `${activeJob.progressPct}%` : 'Starting'}
              </span>
            ) : null}
          </div>
          {generating ? (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                style={{ width: `${Math.max(activeJob.progressPct, 6)}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="px-6 pt-3 text-sn-sm text-[color:var(--r)]">{error}</p> : null}

      {alerts.length ? (
        <ul className="px-3 pb-3 pt-2">
          {alerts.map((alert) => {
            const busy = busyId === alert.id
            const completed = completedCourses[alert.id]
            return (
              <li
                key={alert.id}
                className="group flex flex-col gap-3 rounded-xl px-3 py-4 transition-colors hover:bg-[color:var(--s3)]/50 sm:flex-row sm:items-center sm:gap-6"
              >
                <button
                  type="button"
                  onClick={() => setOpenAlertId(alert.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{alert.title}</p>
                  <p className="mt-1 truncate text-sn-sm text-[color:var(--t3)]">
                    {completed ? 'Course created' : alert.suggested_focus || alert.summary || 'Open to see details'}
                  </p>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  {completed ? (
                    <Button variant="outline" className={ACTION_BTN} asChild>
                      <Link href={`/library/courses/${completed.courseId}`}>Open course</Link>
                    </Button>
                  ) : (
                    <Button
                      className={ACTION_BTN}
                      disabled={busy || generating}
                      onClick={() => void runAction(alert, 'generate')}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <BookOpen className="size-4" />}
                      Create course
                    </Button>
                  )}
                  <Button variant="outline" className={ACTION_BTN} onClick={() => setOpenAlertId(alert.id)}>
                    Details
                    <ChevronRight className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9 rounded-lg text-[color:var(--t3)]"
                    disabled={busy}
                    aria-label={`Dismiss ${alert.title}`}
                    title="Dismiss"
                    onClick={() => void runAction(alert, 'dismiss')}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-6 pb-5 pt-2 text-sn-sm text-[color:var(--t3)]">Nothing needs your attention right now.</p>
      )}

      <CoachingAlertDetail
        alert={openAlert}
        busy={openAlert ? busyId === openAlert.id : false}
        generating={generating}
        onClose={() => setOpenAlertId(null)}
        onAction={(a, action) => void runAction(a, action)}
      />
    </section>
  )
}

function CoachingAlertDetail({
  alert,
  busy,
  generating,
  onClose,
  onAction,
}: {
  alert: CoachingAlert | null
  busy: boolean
  generating: boolean
  onClose: () => void
  onAction: (alert: CoachingAlert, action: AlertAction) => void
}) {
  const evidence = (alert?.evidence ?? []).filter((ev) => ev.snippet?.trim()).slice(0, 5)
  const people = alert?.affected_profile_ids?.length ?? 0

  return (
    <Dialog open={alert != null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        {alert ? (
          <div className="flex min-h-full flex-col">
            <div className="border-b border-[color:var(--line2)] px-6 pb-5 pt-6 pr-14">
              <DialogHeader className="space-y-1.5 text-left">
                <p className="text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Needs attention
                </p>
                <DialogTitle className="text-sn-lg font-semibold leading-snug text-[color:var(--t1)]">
                  {alert.title}
                </DialogTitle>
                <DialogDescription className="text-sn-sm text-[color:var(--t3)]">
                  {formatActivityAgo(alert.created_at) ?? ''}
                </DialogDescription>
              </DialogHeader>

              <dl className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3">
                  <dt className="text-sn-xs text-[color:var(--t3)]">Times seen</dt>
                  <dd className="mt-1 text-sn-xl font-semibold tabular-nums text-[color:var(--t1)]">
                    {alert.signal_count || evidence.length}
                  </dd>
                </div>
                <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3">
                  <dt className="text-sn-xs text-[color:var(--t3)]">Reps involved</dt>
                  <dd className="mt-1 text-sn-xl font-semibold tabular-nums text-[color:var(--t1)]">{people}</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-1 flex-col gap-7 px-6 py-6">
              {alert.summary ? (
                <section className="space-y-2">
                  <h4 className="text-sn-sm font-semibold text-[color:var(--t1)]">What we noticed</h4>
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{alert.summary}</p>
                </section>
              ) : null}

              {alert.suggested_focus ? (
                <section className="space-y-2">
                  <h4 className="text-sn-sm font-semibold text-[color:var(--t1)]">What to train</h4>
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{alert.suggested_focus}</p>
                </section>
              ) : null}

              {evidence.length ? (
                <section className="space-y-3">
                  <h4 className="text-sn-sm font-semibold text-[color:var(--t1)]">Examples</h4>
                  <ul className="space-y-2.5">
                    {evidence.map((ev, i) => (
                      <li
                        key={i}
                        className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t2)]"
                      >
                        {ev.snippet}
                        {ev.channel || ev.provider ? (
                          <p className="mt-1.5 text-sn-xs text-[color:var(--t3)]">
                            {[ev.provider, ev.channel].filter(Boolean).join(' · ')}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>

            <div className="sticky bottom-0 flex flex-col gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4">
              <Button
                className="h-10 w-full rounded-lg text-sn-sm font-semibold"
                disabled={busy || generating}
                onClick={() => onAction(alert, 'generate')}
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <BookOpen className="size-4" />}
                Create training course
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="h-10 rounded-lg text-sn-sm font-medium"
                  disabled={busy}
                  onClick={() => onAction(alert, 'approve')}
                >
                  <Check className="size-4" />
                  Mark reviewed
                </Button>
                <Button
                  variant="outline"
                  className="h-10 rounded-lg text-sn-sm font-medium text-[color:var(--t2)]"
                  disabled={busy}
                  onClick={() => onAction(alert, 'dismiss')}
                >
                  <X className="size-4" />
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
