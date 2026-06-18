'use client'

import Link from 'next/link'
import { ArrowRight, Plug, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { cn } from '@/lib/utils'

type CallCoachingConnectionsIntroProps = {
  requiredToolCount?: number
  gapsCount?: number
  className?: string
}

export function CallCoachingConnectionsIntro({
  requiredToolCount = 0,
  gapsCount = 0,
  className,
}: CallCoachingConnectionsIntroProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] p-5',
        className,
      )}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_28%,transparent)]">
            <Plug className="size-5 text-[color:var(--blue)]" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
              Workspace tool connections
            </h2>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
              {CALL_CAPTURE_REVIEW.pageSubtitleConnections}
            </p>
            <ul className="mt-3 space-y-1.5 text-[12px] text-[color:var(--t2)]">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                Reps connect their own Gmail, Slack, and calendar — not shared admin credentials.
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                {requiredToolCount > 0
                  ? `${requiredToolCount} tool${requiredToolCount !== 1 ? 's' : ''} required for full coaching pipeline coverage.`
                  : 'Configure required tools in workspace settings.'}
                {gapsCount > 0 ? (
                  <span className="font-semibold text-amber-300">
                    {' '}
                    {gapsCount} rep{gapsCount !== 1 ? 's' : ''} still need to connect.
                  </span>
                ) : null}
              </li>
            </ul>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          asChild
          className="shrink-0 gap-1.5 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] shadow-none"
        >
          <Link href="/settings/integrations?tab=workspace">
            Manage integrations
            <ArrowRight className="size-3.5 opacity-70" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  )
}
