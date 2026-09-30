'use client'

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CRMSyncProgress as CRMSyncProgressType } from '@/types'

interface CRMSyncProgressProps {
  provider: string
  progress: CRMSyncProgressType | null
  className?: string
}

function percent(progress: CRMSyncProgressType | null): number {
  if (!progress) return 0
  if (progress.type === 'complete') return 100
  const total = progress.deals_total
  const fetched = progress.deals_fetched ?? 0
  if (total && total > 0) return Math.min(99, Math.round((fetched / total) * 100))
  if (progress.message?.includes('Analyzing')) return 70
  if (fetched > 0) return Math.min(55, 15 + fetched)
  return 8
}

export function CRMSyncProgress({ provider, progress, className }: CRMSyncProgressProps) {
  const isComplete = progress?.type === 'complete'
  const isError = progress?.type === 'error'
  const pct = percent(progress)

  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4',
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--t1)]">
          {isComplete ? (
            <CheckCircle2 className="size-4 text-[color:var(--blue)]" aria-hidden />
          ) : isError ? (
            <AlertCircle className="size-4 text-destructive" aria-hidden />
          ) : (
            <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" aria-hidden />
          )}
          {isComplete
            ? `${provider} pipeline sync complete`
            : isError
              ? `${provider} sync failed`
              : `Syncing deals from ${provider}…`}
        </div>
        {!isError && !isComplete ? (
          <span className="text-xs tabular-nums text-[color:var(--t2)]">{pct}%</span>
        ) : null}
      </div>

      {!isComplete && !isError ? (
        <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}

      {progress?.message ? (
        <p className="text-xs text-[color:var(--t2)]">{progress.message}</p>
      ) : null}

      {isComplete ? (
        <p className="mt-1 text-xs text-[color:var(--t2)]">
          {progress.deals_fetched ?? 0} deals · {progress.objections_found ?? 0} objections in Company Information
        </p>
      ) : null}
    </div>
  )
}
