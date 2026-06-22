'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, BookOpen, Check, ExternalLink, Loader2, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  approveCoachingAlert,
  dismissCoachingAlert,
  generateCourseFromAlert,
  listCoachingAlerts,
  type CoachingAlert,
} from '@/features/workspace/coachingAlertsApi'
import { Button } from '@/components/ui/button'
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

export function WorkspaceCoachingAlertsPanel({ className }: { className?: string }) {
  const { getToken } = useAuthStore()
  const [alerts, setAlerts] = useState<CoachingAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null)
  const [completedCourses, setCompletedCourses] = useState<
    Record<string, { courseId: string; title: string }>
  >({})

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const res = await listCoachingAlerts({ token }, 'pending')
      setAlerts(res.alerts)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load alerts')
    } finally {
      setLoading(false)
    }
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

  const runAction = async (
    alert: CoachingAlert,
    action: 'approve' | 'dismiss' | 'generate',
  ) => {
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
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className={cn('flex items-center gap-2 text-[13px] text-[color:var(--t2)]', className)}>
        <Loader2 className="size-4 animate-spin" />
        Loading coaching signals…
      </div>
    )
  }

  const showPanel = alerts.length > 0 || activeJob || Object.keys(completedCourses).length > 0
  if (!showPanel) {
    return null
  }

  return (
    <section
      id="coaching-alerts"
      className={cn('rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]', className)}
    >
      <div className="flex items-center gap-2 border-b border-[color:var(--line)] px-5 py-3">
        <AlertTriangle className="size-4 text-amber-400" />
        <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Needs attention</h3>
        <span className="ml-auto text-[11px] text-[color:var(--t3)]">{alerts.length} open</span>
      </div>

      {activeJob ? (
        <div className="border-b border-[color:var(--line)] px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[color:var(--t1)]">
                {activeJob.status === 'complete'
                  ? 'Course generated'
                  : activeJob.status === 'failed'
                    ? 'Course generation failed'
                    : 'Generating training course…'}
              </p>
              <p className="truncate text-[11px] text-[color:var(--t3)]">{activeJob.alertTitle}</p>
              {activeJob.stepLabel && activeJob.status === 'running' ? (
                <p className="text-[11px] text-[color:var(--t2)]">{activeJob.stepLabel}</p>
              ) : null}
              {activeJob.error ? (
                <p className="text-[11px] text-red-400">{activeJob.error}</p>
              ) : null}
            </div>
            {activeJob.status === 'complete' && activeJob.courseId ? (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/library/courses/${activeJob.courseId}`}>
                  <ExternalLink className="mr-1 size-3.5" />
                  Open course
                </Link>
              </Button>
            ) : activeJob.status === 'queued' || activeJob.status === 'running' ? (
              <div className="flex items-center gap-2 text-[11px] text-[color:var(--t3)]">
                <Loader2 className="size-3.5 animate-spin" />
                {activeJob.progressPct > 0 ? `${activeJob.progressPct}%` : 'Starting…'}
              </div>
            ) : null}
          </div>
          {(activeJob.status === 'queued' || activeJob.status === 'running') && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                style={{ width: `${Math.max(activeJob.progressPct, 6)}%` }}
              />
            </div>
          )}
        </div>
      ) : null}

      {error ? <p className="px-5 py-2 text-[12px] text-red-400">{error}</p> : null}

      {alerts.length ? (
        <ul className="divide-y divide-[color:var(--line)]">
          {alerts.map((alert) => {
            const busy = busyId === alert.id
            const completed = completedCourses[alert.id]
            return (
              <li key={alert.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-[color:var(--t1)]">{alert.title}</p>
                    {alert.summary ? (
                      <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                        {alert.summary}
                      </p>
                    ) : null}
                    {alert.suggested_focus ? (
                      <p className="mt-1 text-[11px] text-[color:var(--t3)]">
                        Focus: {alert.suggested_focus}
                      </p>
                    ) : null}
                    {alert.evidence?.length ? (
                      <ul className="mt-2 space-y-1 text-[11px] text-[color:var(--t3)]">
                        {alert.evidence.slice(0, 3).map((ev, i) => (
                          <li key={i} className="truncate">
                            {ev.channel ? `[${ev.channel}] ` : ''}
                            {ev.snippet}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {completed ? (
                      <p className="mt-2 text-[11px]">
                        <Link
                          href={`/library/courses/${completed.courseId}`}
                          className="inline-flex items-center gap-1 text-[color:var(--blue)] hover:underline"
                        >
                          <ExternalLink className="size-3" />
                          Open generated course
                        </Link>
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void runAction(alert, 'dismiss')}
                    >
                      <X className="mr-1 size-3.5" />
                      Dismiss
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void runAction(alert, 'approve')}
                    >
                      <Check className="mr-1 size-3.5" />
                      Review
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy || activeJob?.status === 'running'}
                      onClick={() => void runAction(alert, 'generate')}
                    >
                      {busy ? (
                        <Loader2 className="mr-1 size-3.5 animate-spin" />
                      ) : (
                        <BookOpen className="mr-1 size-3.5" />
                      )}
                      Generate course
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-5 py-4 text-[12px] text-[color:var(--t3)]">
          No open coaching signals. Check notifications for recent alerts.
        </p>
      )}
    </section>
  )
}
