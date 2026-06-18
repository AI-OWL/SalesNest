'use client'

import Link from 'next/link'
import { ArrowRight, ClipboardList, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { cn } from '@/lib/utils'

type CallCoachingReviewsIntroProps = {
  readyCount?: number
  isAdmin?: boolean
  className?: string
}

export function CallCoachingReviewsIntro({
  readyCount = 0,
  isAdmin = false,
  className,
}: CallCoachingReviewsIntroProps) {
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
            <ClipboardList className="size-5 text-[color:var(--blue)]" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
              {isAdmin ? 'Team call review queue' : 'Your call review queue'}
            </h2>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
              {isAdmin
                ? 'Review AI coaching summaries for any rep on your team — including calls still in rep review.'
                : CALL_CAPTURE_REVIEW.pageSubtitle}
            </p>
            <ul className="mt-3 space-y-1.5 text-[12px] text-[color:var(--t2)]">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                AI generates a coaching summary after each recorded call — strengths, gaps, and talk-track notes.
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                {isAdmin
                  ? 'Open any call to read the full AI coaching package and rep notes.'
                  : 'Review and edit before releasing to your manager.'}
                {readyCount > 0 ? (
                  <span className="font-semibold text-emerald-300">
                    {' '}
                    {readyCount} call{readyCount !== 1 ? 's' : ''} waiting now.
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
          <Link href="/settings/integrations?tab=call-capture">
            Connect call providers
            <ArrowRight className="size-3.5 opacity-70" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  )
}
