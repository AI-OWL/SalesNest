'use client'

import type { CSSProperties } from 'react'
import dynamic from 'next/dynamic'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Session, SessionStatus } from '@/lib/types/sessions'
import { ScoreRing } from './ScoreRing'
import { TrendSparkline } from './TrendSparkline'
import { formatSessionWhen } from './sessionDates'
import { getScoreColor } from './scoreColor'
import { SESSION_ROSTER_GRID_STYLE } from './sessionTableGrid'

/** Framer-motion + expanded coaching UI load only when a row is opened. */
const ExpandedSession = dynamic(
  () => import('./ExpandedSession').then((m) => ({ default: m.ExpandedSession })),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[120px] items-center justify-center bg-[color:var(--s2)]/80 px-6 py-8">
        <p className="text-xs text-muted-foreground">Loading session details…</p>
      </div>
    ),
  },
)

function statusMeta(status: SessionStatus): { label: string; className: string } {
  switch (status) {
    case 'completed':
      return {
        label: 'COMPLETED',
        className:
          'border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] text-[color:var(--blue)]',
      }
    case 'in_progress':
      return {
        label: 'IN PROGRESS',
        className:
          'border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_08%,var(--s3))] text-[color:var(--t1)]',
      }
    case 'needs_review':
      return {
        label: 'NEEDS REVIEW',
        className:
          'border border-[color:color-mix(in_oklab,var(--a)_32%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s3))] text-[color:var(--t1)]',
      }
    default:
      return {
        label: status,
        className: 'border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
      }
  }
}

export function SessionRow({
  session,
  isExpanded,
  onToggle,
  onOpenAnalysis,
}: {
  session: Session
  isExpanded: boolean
  onToggle: () => void
  /** Rep / module cell — opens straight-to-the-point analysis modal */
  onOpenAnalysis: () => void
}) {
  const score = session.score
  const hasScore = score > 0
  const scoreColor = hasScore ? getScoreColor(score) : undefined
  const delta = session.scoreDelta
  const status = statusMeta(session.status)
  const repBg = `${session.rep.avatarColor}18`

  const gridStyle = SESSION_ROSTER_GRID_STYLE as CSSProperties

  return (
    <>
      <div
        role="row"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-label={`${session.rep.name}, ${session.moduleTitle}. Press Enter to ${isExpanded ? 'collapse' : 'expand'} session details.`}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggle()
          }
        }}
        className={cn(
          'grid cursor-pointer border-b border-[color:color-mix(in_oklab,var(--line)_85%,transparent)] px-6 py-3 transition-colors duration-200',
          'hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))]',
          isExpanded && 'bg-[color:color-mix(in_oklab,var(--t1)_7%,var(--s2))]',
        )}
        style={gridStyle}
      >
        <div role="gridcell" className="flex min-w-0 items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpenAnalysis()
            }}
            className="flex min-w-0 max-w-full cursor-pointer items-center gap-3 rounded-lg border border-transparent p-1 text-left transition-colors hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
            aria-label={`Open analysis for ${session.rep.name}`}
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-[color:var(--line2)]"
              style={{ backgroundColor: repBg, color: session.rep.avatarColor }}
            >
              {session.rep.initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                {session.rep.name}
              </p>
              <p className="mt-0.5 truncate text-[11.5px] leading-snug text-[color:var(--t2)]">
                {session.moduleTitle}
              </p>
            </div>
          </button>
        </div>
        <div role="gridcell" className="flex items-center">
          <div className="flex items-center gap-2.5">
            <ScoreRing score={score} size={36} />
            <div className="flex min-h-[34px] flex-col justify-center gap-0.5">
              <span
                className={cn(
                  'text-sm font-bold tabular-nums leading-none',
                  !hasScore && 'text-[color:var(--t3)]',
                )}
                style={hasScore ? { color: scoreColor } : undefined}
              >
                {hasScore ? score : '—'}
              </span>
              {hasScore && delta !== 0 ? (
                <span
                  className={cn(
                    'text-[10px] font-semibold tabular-nums',
                    delta > 0 ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
                  )}
                >
                  {delta > 0 ? `+${delta}` : delta} pts
                </span>
              ) : session.status === 'in_progress' && !hasScore ? (
                <span className="text-[10px] font-medium text-[color:var(--t3)]">Not scored</span>
              ) : null}
            </div>
          </div>
        </div>
        <div role="gridcell" className="flex items-center text-[13px] tabular-nums text-[color:var(--t2)]">
          {session.durationMins > 0 ? `${session.durationMins}m` : '—'}
        </div>
        <div role="gridcell" className="flex items-center">
          <TrendSparkline values={session.trendData} latestScore={score > 0 ? score : 0} />
        </div>
        <div role="gridcell" className="flex items-center text-[13px] text-[color:var(--t2)]">
          {formatSessionWhen(session.completedAt)}
        </div>
        <div role="gridcell" className="flex items-center justify-end gap-1.5">
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em]',
              status.className,
            )}
          >
            {status.label}
          </span>
          <ChevronDown
            className={cn('h-4 w-4 shrink-0 text-[color:var(--t3)] transition-transform', isExpanded && 'rotate-180')}
            aria-hidden
          />
        </div>
      </div>
      {isExpanded ? (
        <div className="border-b border-[color:var(--line)] bg-[color:var(--s2)]/90">
          <ExpandedSession session={session} animateBars />
        </div>
      ) : null}
    </>
  )
}
