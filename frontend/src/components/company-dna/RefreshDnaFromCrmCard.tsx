'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, DatabaseZap, Loader2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome'
import {
  fetchRefreshDnaFromCrmStatus,
  postRefreshDnaFromCrm,
  type RefreshDnaFromCrmStatusWire,
} from '@/lib/api/companyDna'

type Props = {
  staleHint: boolean
  modulesStaleCount: number
  crmRefreshStatus?: string | null
  onComplete: () => void
  className?: string
}

export function RefreshDnaFromCrmCard({
  staleHint,
  modulesStaleCount,
  crmRefreshStatus,
  onComplete,
  className,
}: Props) {
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<RefreshDnaFromCrmStatusWire | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const poll = useCallback(async () => {
    const r = await fetchRefreshDnaFromCrmStatus()
    if (r.error || !r.data) return
    setStatus(r.data)
    if (r.data.status === 'complete' || r.data.status === 'failed') {
      stopPoll()
      setRunning(false)
      if (r.data.status === 'complete') onComplete()
      if (r.data.status === 'failed') setError(r.data.error || 'CRM refresh failed')
    }
  }, [onComplete, stopPoll])

  useEffect(() => () => stopPoll(), [stopPoll])

  useEffect(() => {
    if (crmRefreshStatus !== 'pending' && crmRefreshStatus !== 'started') return
    setRunning(true)
    void poll()
    pollRef.current = setInterval(() => void poll(), 2500)
    return () => stopPoll()
  }, [crmRefreshStatus, poll, stopPoll])

  const start = useCallback(async () => {
    setError(null)
    setRunning(true)
    const r = await postRefreshDnaFromCrm(90)
    if (r.error || !r.data) {
      setRunning(false)
      setError(r.error || 'Could not start CRM refresh')
      return
    }
    void poll()
    pollRef.current = setInterval(() => void poll(), 2500)
  }, [poll])

  const refreshPending =
    status?.status === 'pending' || status?.status === 'started' || status?.status === 'running'
  const isPending = running || refreshPending
  const showStaleBanner = staleHint || (modulesStaleCount > 0 && !isPending)

  return (
    <div className={cn('space-y-3', className)}>
      <div
        className={cn(
          ENTERPRISE_SURFACE_PANEL,
          'flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <div className="flex min-w-0 gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]">
            <DatabaseZap className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Refresh DNA from CRM</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
              Re-pull contacts, lost-deal objections, and buyer language from your connected CRM into Company DNA.
              Draft modules in the library are flagged until you regenerate them.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void start()}
          disabled={isPending}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="size-3.5" aria-hidden />
          )}
          {isPending ? 'Refreshing…' : 'Refresh from CRM'}
        </button>
      </div>

      {isPending && status ? (
        <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-4 py-3 text-[12px] text-[color:var(--t2)]">
          <p className="font-medium text-[color:var(--t1)]">Pulling CRM data…</p>
          <p className="mt-1 tabular-nums">
            {status.deals_analyzed} deals analyzed · {status.objections_found} objections found ·{' '}
            {status.modules_marked_stale || modulesStaleCount} modules marked for regeneration
          </p>
        </div>
      ) : null}

      {error ? <p className="text-[12px] text-destructive">{error}</p> : null}

      {showStaleBanner ? (
        <div className="flex gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s2))] px-4 py-3.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[color:var(--a)]" aria-hidden />
          <div className="min-w-0 text-[12px] leading-relaxed text-[color:var(--t2)]">
            <p className="font-semibold text-[color:var(--t1)]">
              {modulesStaleCount > 0
                ? `${modulesStaleCount} draft module${modulesStaleCount === 1 ? '' : 's'} need regeneration`
                : 'Company DNA changed — regenerate draft modules'}
            </p>
            <p className="mt-1">
              Open a course in the{' '}
              <Link href="/library" className="font-medium text-[color:var(--blue)] hover:underline">
                library
              </Link>{' '}
              and regenerate content so drills use the latest objections and buyer context.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
