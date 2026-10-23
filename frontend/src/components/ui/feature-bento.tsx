'use client'

import {
  BookOpenCheck,
  Clock3,
  Gauge,
  RefreshCw,
  Target,
  TrendingDown,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type FeatureBentoProps = {
  className?: string
  /** Compact layout for landing snap screens */
  compact?: boolean
}

const card =
  'flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'

/**
 * Problem-evidence bento — solid, muted surfaces; accent only on icon + number.
 */
export function FeatureBento({ className, compact = false }: FeatureBentoProps) {
  return (
    <div className={cn('mx-auto w-full max-w-6xl px-[clamp(16px,4vw,40px)]', className)}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Hero — quota gap */}
        <div
          className={cn(
            card,
            'bg-[#fff5f5] sm:col-span-2 lg:row-span-2',
            compact ? 'p-5 sm:p-6' : 'p-8',
          )}
        >
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200/80">
              <Target className="size-3 text-rose-600" aria-hidden />
              Salesforce State of Sales
            </div>
            <h3
              className={cn(
                'mt-3 font-[family-name:var(--font-display)] font-bold tracking-tight text-[color:var(--text,#0f172a)]',
                compact
                  ? 'text-[clamp(1.5rem,2.8vw,2.25rem)] leading-[1.1]'
                  : 'text-4xl',
              )}
            >
              <span className="text-rose-600">84%</span> of reps missed quota
            </h3>
            <p
              className={cn(
                'mt-2 max-w-lg text-slate-600',
                compact ? 'text-[13px] leading-snug sm:text-sm' : 'text-base',
              )}
            >
              They still spend 70% of time on non selling work, so hard calls get practiced on
              live pipeline.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-rose-200/70 pt-3">
            <div>
              <p className="text-xl font-bold tabular-nums text-[color:var(--text,#0f172a)] sm:text-2xl">
                70%
              </p>
              <p className="text-[11px] leading-snug text-slate-500 sm:text-xs">
                time on non selling work
              </p>
            </div>
            <div>
              <p className="text-xl font-bold text-[color:var(--text,#0f172a)] sm:text-2xl">
                Live deals
              </p>
              <p className="text-[11px] leading-snug text-slate-500 sm:text-xs">
                where practice still happens
              </p>
            </div>
          </div>
        </div>

        {/* Turnover */}
        <div className={cn(card, 'bg-[#fffbeb]', compact ? 'p-4 sm:p-5' : 'p-6')}>
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden />
          </div>
          <div>
            <p
              className={cn(
                'font-bold tabular-nums text-amber-800',
                compact ? 'text-3xl' : 'text-4xl',
              )}
            >
              41%
            </p>
            <p className="mt-1 text-[13px] font-medium leading-snug text-slate-700">
              of field teams lose half their reps or more each year
            </p>
            <p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-slate-400">
              SPOTIO State of Field Sales
            </p>
          </div>
        </div>

        {/* Onboarding fix */}
        <div className={cn(card, 'bg-[#ecfdf5]', compact ? 'p-4 sm:p-5' : 'p-6')}>
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <BookOpenCheck className="size-4" strokeWidth={1.75} aria-hidden />
          </div>
          <div>
            <p
              className={cn(
                'font-bold leading-snug text-[color:var(--text,#0f172a)]',
                compact ? 'text-[15px] sm:text-base' : 'text-xl',
              )}
            >
              Structured enablement cuts time to standard in half
            </p>
            <p className="mt-1 text-[13px] leading-snug text-slate-600">
              Improves three year retention by 58%. Practice beats tribal handoffs for every seat.
            </p>
          </div>
        </div>

        {/* Seat cost */}
        <div className={cn(card, 'bg-[#f8fafc]', compact ? 'p-4 sm:p-5' : 'p-6')}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Per seat
            </span>
            <TrendingDown className="size-4 text-rose-500" aria-hidden />
          </div>
          <div>
            <p
              className={cn(
                'font-bold tabular-nums text-[color:var(--text,#0f172a)]',
                compact ? 'text-xl sm:text-2xl' : 'text-3xl',
              )}
            >
              $157K to $298K
            </p>
            <p className="mt-1 text-[13px] leading-snug text-slate-600">
              Turnover cost over three years with two replacement cycles
            </p>
          </div>
        </div>

        {/* Ramp */}
        <div className={cn(card, 'bg-[#eef2ff]', compact ? 'p-4 sm:p-5' : 'p-6')}>
          <div className="mb-1 flex items-center gap-1.5 text-indigo-600">
            <Clock3 className="size-3.5" aria-hidden />
            <span className="text-[10px] font-semibold uppercase tracking-wider">SDR ramp</span>
          </div>
          <p
            className={cn(
              'font-bold tabular-nums text-indigo-900',
              compact ? 'text-3xl' : 'text-4xl',
            )}
          >
            3.1 to 3.2
          </p>
          <p className="mt-0.5 text-[13px] font-medium text-slate-700">months to productive</p>
          <p className="mt-1.5 text-[10px] text-slate-400">
            Bridge Group · cost about 3× base (Xactly)
          </p>
        </div>

        {/* AI payoff */}
        <div className={cn(card, 'bg-[#eff6ff]', compact ? 'p-4 sm:p-5' : 'p-6')}>
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-sky-100 text-[#2563eb]">
            <Gauge className="size-4" strokeWidth={1.75} aria-hidden />
          </div>
          <p
            className={cn(
              'font-bold tabular-nums text-[#1d4ed8]',
              compact ? 'text-3xl' : 'text-4xl',
            )}
          >
            3×
          </p>
          <p className="mt-1 text-[13px] font-medium leading-snug text-slate-700">
            more effective at hitting goals with AI
          </p>
          <p className="mt-1.5 text-[10px] text-slate-400">Highspot State of Sales Enablement</p>
        </div>
      </div>
    </div>
  )
}

export default FeatureBento
