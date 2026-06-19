'use client'

import type { ReactNode } from 'react'
import { Sparkles, ThumbsDown, ThumbsUp, Lightbulb, User } from 'lucide-react'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'
import type { CallCoachingKeyMoment } from '@/features/call-capture/callCoachingAnalysis'

export const REPORT_BODY = 'text-[color:var(--t2)]'
export const REPORT_MUTED = 'text-[color:color-mix(in_oklab,var(--t2)_82%,var(--t1)_18%)]'
export const REPORT_CAPTION = 'text-[color:color-mix(in_oklab,var(--t2)_68%,var(--t1)_32%)]'

export function formatMs(ms?: number) {
  if (ms == null) return ''
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function momentStyles(type: CallCoachingKeyMoment['type']) {
  if (type === 'win') {
    return {
      border: 'border-l-emerald-500',
      badge: 'bg-emerald-500/15 text-emerald-300',
      icon: ThumbsUp,
    }
  }
  if (type === 'miss') {
    return {
      border: 'border-l-amber-500',
      badge: 'bg-amber-500/15 text-amber-200',
      icon: ThumbsDown,
    }
  }
  return {
    border: 'border-l-sky-500',
    badge: 'bg-sky-500/15 text-sky-200',
    icon: Lightbulb,
  }
}

export function momentTypeLabel(type: CallCoachingKeyMoment['type']) {
  if (type === 'win') return 'Win'
  if (type === 'miss') return 'Miss'
  return 'Tip'
}

export function InsightBullets({
  title,
  items,
  tone,
}: {
  title: string
  items: string[]
  tone: 'success' | 'warning' | 'neutral'
}) {
  if (!items.length) return null
  const iconClass =
    tone === 'success' ? 'text-emerald-400' : tone === 'warning' ? 'text-amber-300' : 'text-[color:var(--blue)]'

  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
      <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</h2>
      <ul className="mt-3 space-y-2.5">
        {items.map((item) => (
          <li key={item} className={cn('flex items-start gap-2.5 text-[13px] leading-relaxed', REPORT_BODY)}>
            <Sparkles className={cn('mt-0.5 size-3.5 shrink-0', iconClass)} aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ParticipantChip({
  name,
  role,
  repName,
}: {
  name: string
  role?: string
  repName: string
}) {
  const isRep = role === 'rep'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        isRep
          ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
      )}
    >
      {isRep ? <User className="size-3" aria-hidden /> : null}
      {name}
      {isRep ? ` (${repName === name ? 'you' : 'rep'})` : ''}
    </span>
  )
}

export function ReportEmptyState({
  message,
  icon,
}: {
  message: string
  icon?: ReactNode
}) {
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6')}>
      <div className="flex items-start gap-3">
        {icon}
        <p className={cn('text-[13px]', REPORT_BODY)}>{message}</p>
      </div>
    </section>
  )
}

export function TranscriptRetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
    >
      Try fetching transcript again
    </button>
  )
}
