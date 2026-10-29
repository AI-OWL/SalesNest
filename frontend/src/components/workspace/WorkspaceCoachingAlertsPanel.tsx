'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Loader2,
  PartyPopper,
  ShieldAlert,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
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
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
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
const CARD_WIDTH = 280
const CARD_GAP = 12

/** Worst-first so the alerts needing attention most sit at the front of the scroller. */
const SEVERITY_RANK: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 }

const SEVERITY_SHELL: Record<string, string> = {
  critical: REP_KPI_ICON_SHELL.red,
  high: REP_KPI_ICON_SHELL.amber,
  medium: REP_KPI_ICON_SHELL.amber,
  low: REP_KPI_ICON_SHELL.neutral,
}

const ATTENTION_ICON: Record<string, LucideIcon> = {
  needs_manager_attention: Users,
  compliance_issue: ShieldAlert,
  needs_training: GraduationCap,
}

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
  const [reduceMotion, setReduceMotion] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduceMotion(mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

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

  const showPanel = alerts.length > 0 || activeJob || Object.keys(completedCourses).length > 0
  const sortedAlerts = useMemo(
    () =>
      [...alerts].sort(
        (a, b) =>
          (SEVERITY_RANK[b.severity] ?? 1) - (SEVERITY_RANK[a.severity] ?? 1) ||
          b.signal_count - a.signal_count,
      ),
    [alerts],
  )

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4)
  }, [])

  useEffect(() => {
    updateScrollState()
  }, [sortedAlerts.length, updateScrollState])

  const scrollByCards = useCallback(
    (direction: 1 | -1) => {
      scrollerRef.current?.scrollBy({
        left: direction * (CARD_WIDTH + CARD_GAP) * 2,
        behavior: reduceMotion ? 'auto' : 'smooth',
      })
    },
    [reduceMotion],
  )

  if (loading) {
    return (
      <section
        className={cn(
          'flex flex-col gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] py-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
          className,
        )}
        aria-busy="true"
      >
        <span className="mx-6 h-4 w-32 animate-pulse rounded bg-[color:var(--s4)]" />
        <div className="flex gap-3 overflow-hidden px-3">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="flex h-[192px] w-[280px] shrink-0 flex-col gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4"
            >
              <span className="size-9 animate-pulse rounded-xl bg-[color:var(--s4)]" />
              <span className="h-3.5 w-3/4 animate-pulse rounded bg-[color:var(--s4)]" />
              <span className="h-3 w-full animate-pulse rounded bg-[color:var(--s4)]" />
              <span className="h-3 w-5/6 animate-pulse rounded bg-[color:var(--s4)]" />
              <span className="mt-auto h-9 w-full animate-pulse rounded-lg bg-[color:var(--s4)]" />
            </span>
          ))}
        </div>
      </section>
    )
  }

  if (!showPanel) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
          className,
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
          <PartyPopper className="size-5" aria-hidden />
        </span>
        <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">Needs attention</h3>
        <p className="max-w-[26ch] text-sn-sm text-[color:var(--t3)]">
          Nothing needs your attention right now — the team is on track.
        </p>
      </motion.section>
    )
  }

  const generating = activeJob?.status === 'queued' || activeJob?.status === 'running'
  const openAlert = alerts.find((a) => a.id === openAlertId) ?? null

  return (
    <motion.section
      id="coaching-alerts"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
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
        <div className="relative">
          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-3 pb-1 pt-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {sortedAlerts.map((alert, idx) => {
                const busy = busyId === alert.id
                const completed = completedCourses[alert.id]
                const shell = SEVERITY_SHELL[alert.severity] ?? SEVERITY_SHELL.medium
                const AttentionIcon = ATTENTION_ICON[alert.attention_type] ?? AlertTriangle
                const urgent = alert.severity === 'critical' || alert.severity === 'high'
                return (
                  <motion.article
                    key={alert.id}
                    layout
                    initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 28,
                      mass: 0.85,
                      delay: reduceMotion ? 0 : idx * 0.05,
                    }}
                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                    className="group relative flex w-[280px] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-[border-color,box-shadow] duration-200 hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] dark:hover:border-[color:rgba(255,255,255,0.14)] dark:hover:shadow-[0_4px_18px_rgba(0,0,0,0.32)]"
                  >
                    {urgent ? (
                      <span
                        className={cn(
                          'absolute right-3 top-3 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset',
                          shell,
                        )}
                      >
                        {alert.severity}
                      </span>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setOpenAlertId(alert.id)}
                      className="flex flex-1 flex-col items-start gap-2.5 text-left focus-visible:outline-none"
                    >
                      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', shell)}>
                        <AttentionIcon className="size-[18px]" strokeWidth={2} aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <p className="line-clamp-2 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">
                          {alert.title}
                        </p>
                        <p className="mt-1 line-clamp-2 text-sn-xs leading-relaxed text-[color:var(--t3)]">
                          {completed ? 'Course created' : alert.suggested_focus || alert.summary || 'Open to see details'}
                        </p>
                      </span>
                    </button>

                    <div className="flex flex-col gap-2">
                      {completed ? (
                        <Button variant="outline" className={cn(ACTION_BTN, 'w-full')} asChild>
                          <Link href={`/library/courses/${completed.courseId}`}>Open course</Link>
                        </Button>
                      ) : (
                        <Button
                          className={cn(ACTION_BTN, 'w-full gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.08)]')}
                          disabled={busy || generating}
                          onClick={() => void runAction(alert, 'generate')}
                        >
                          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                          Create course
                        </Button>
                      )}
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          className={cn(ACTION_BTN, 'flex-1 gap-1')}
                          onClick={() => setOpenAlertId(alert.id)}
                          aria-label={`View details for ${alert.title}`}
                        >
                          Details
                          <ChevronRight className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 shrink-0 rounded-lg text-[color:var(--t3)]"
                          disabled={busy}
                          aria-label={`Dismiss ${alert.title}`}
                          title="Dismiss"
                          onClick={() => void runAction(alert, 'dismiss')}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.article>
                )
              })}
            </AnimatePresence>
          </div>

          {canScrollLeft ? (
            <button
              type="button"
              onClick={() => scrollByCards(-1)}
              aria-label="Scroll to previous alerts"
              className="absolute left-1 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] shadow-[0_2px_10px_rgba(0,0,0,0.14)] transition-colors hover:bg-[color:var(--s3)] sm:flex"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
          ) : null}
          {canScrollRight ? (
            <button
              type="button"
              onClick={() => scrollByCards(1)}
              aria-label="Scroll to more alerts"
              className="absolute right-1 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] shadow-[0_2px_10px_rgba(0,0,0,0.14)] transition-colors hover:bg-[color:var(--s3)] sm:flex"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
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
    </motion.section>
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
                className="h-10 w-full gap-1.5 rounded-lg text-sn-sm font-semibold"
                disabled={busy || generating}
                onClick={() => onAction(alert, 'generate')}
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {busy ? 'Starting…' : 'Create training course'}
              </Button>
              <p className="text-center text-sn-xs text-[color:var(--t3)]">
                Builds a short course targeting this gap — ready in about a minute.
              </p>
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
