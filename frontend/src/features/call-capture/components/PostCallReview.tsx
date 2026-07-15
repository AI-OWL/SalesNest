'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileText, Sparkles, Target } from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  normalizeCoachingScore,
  resolveCallCoachingReportView,
} from '@/features/call-capture/callCoachingAnalysis'
import { callDurationLabel } from '@/features/call-capture/sessionUtils'
import { listHatchEnrollments } from '@/features/hatch-learning/api'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { cn } from '@/lib/utils'
import {
  buildDimensionTrends,
  dimensionScoreColor,
  formatCallDateTime,
  postCallReviewSubtitle,
  postCallReviewTitle,
  resolvePerformanceDimensions,
  suggestHatchModule,
  type HatchModuleSuggestion,
} from '@/features/call-capture/postCallReviewData'
import {
  ImprovementsTab,
  PerformanceTab,
  TranscriptTab,
} from '@/features/call-capture/components/postCallReviewTabs'
import {
  REPORT_CAPTION,
  REPORT_MUTED,
  ReportEmptyState,
  TranscriptRetryButton,
} from '@/features/call-capture/components/callCoachingReportShared'
import { Clock } from 'lucide-react'

type ReviewTab = 'performance' | 'transcript' | 'improvements'

const REVIEW_TABS = [
  { id: 'performance' as const, label: 'Performance', icon: Sparkles },
  { id: 'transcript' as const, label: 'Transcript', icon: FileText },
  { id: 'improvements' as const, label: 'Improvements', icon: Target },
]

function ReviewHeader({
  session,
  score,
  verdict,
}: {
  session: UnifiedSession
  score: number | null
  verdict: string | null
}) {
  const duration = callDurationLabel(session)
  const subtitle = postCallReviewSubtitle(session)
  const when = formatCallDateTime(session.started_at || session.ended_at)

  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden p-0')}>
      <div className="border-b border-[color:var(--line2)] p-6 sm:p-8">
        <p className={cn('text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Post-call review</p>
        <h1 className="mt-2 text-[clamp(1.35rem,3vw,1.75rem)] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {postCallReviewTitle(session)}
        </h1>
        {subtitle ? <p className={cn('mt-1 text-[14px]', REPORT_MUTED)}>{subtitle}</p> : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[color:var(--t2)]">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
            {when}
          </span>
          {duration ? (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Duration</span>
              {duration}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
        {score != null ? (
          <div>
            <p className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
              Overall performance
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className="text-[clamp(3rem,8vw,4.25rem)] font-semibold leading-none tabular-nums tracking-[-0.04em]"
                style={{ color: dimensionScoreColor(score) }}
              >
                {score}
              </span>
              <span className={cn('pb-2 text-[14px] font-medium', REPORT_MUTED)}>/ 100</span>
            </div>
          </div>
        ) : (
          <p className={cn('text-[13px]', REPORT_MUTED)}>Score pending analysis.</p>
        )}

        {verdict ? (
          <blockquote className="max-w-xl border-l-[3px] border-[color:var(--blue)] pl-4">
            <p className="text-[15px] font-medium leading-snug text-[color:var(--t1)]">&ldquo;{verdict}&rdquo;</p>
            <p className={cn('mt-1 text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Call verdict</p>
          </blockquote>
        ) : null}
      </div>
    </section>
  )
}

export type PostCallReviewProps = {
  session: UnifiedSession
  recentSessions?: UnifiedSession[]
  onRetryTranscript?: () => void
  showTranscriptRetry?: boolean
}

export function PostCallReview({
  session,
  recentSessions = [],
  onRetryTranscript,
  showTranscriptRetry = false,
}: PostCallReviewProps) {
  const [tab, setTab] = useState<ReviewTab>('performance')
  const [moduleSuggestion, setModuleSuggestion] = useState<HatchModuleSuggestion | null>(null)

  const view = resolveCallCoachingReportView(session)
  const score = normalizeCoachingScore(view?.rep.overall_score)
  const verdict = view?.rep.headline?.trim() || view?.rep.summary?.split(/(?<=[.!?])\s+/)[0] || null

  const dimensions = useMemo(
    () => (view ? resolvePerformanceDimensions(session, view) : []),
    [session, view],
  )

  const trends = useMemo(
    () => buildDimensionTrends(recentSessions.length ? recentSessions : [session], session.id),
    [recentSessions, session],
  )

  useEffect(() => {
    if (!dimensions.length) return
    let cancelled = false
    void listHatchEnrollments({ view: 'outline' })
      .then((enrollments) => {
        if (cancelled) return
        const rows = Array.isArray(enrollments) ? enrollments : []
        const modules = rows.flatMap((e) =>
          (e.modules ?? []).map((m: { id: string; title: string }) => ({ id: m.id, title: m.title })),
        )
        setModuleSuggestion(suggestHatchModule(dimensions, modules))
      })
      .catch(() => {
        if (!cancelled) setModuleSuggestion(suggestHatchModule(dimensions, []))
      })
    return () => {
      cancelled = true
    }
  }, [dimensions])

  const noTranscript =
    view?.rep.summary === 'No transcript captured.' || view?.meeting.summary === 'No transcript captured.'

  if (!view) {
    return (
      <ReportEmptyState
        message="Your post-call review is not ready yet."
        icon={<Sparkles className="size-5 shrink-0 text-[color:var(--t3)]" aria-hidden />}
      />
    )
  }

  const hatchSuggestion = moduleSuggestion ?? suggestHatchModule(dimensions, [])

  return (
    <div className="space-y-5">
      <ReviewHeader session={session} score={score} verdict={verdict} />

      <div className="border-b border-[color:var(--line2)] pb-1">
        <PageSectionTabBar tabs={REVIEW_TABS} active={tab} onChange={setTab} ariaLabel="Post-call review sections" />
      </div>

      {showTranscriptRetry && noTranscript && onRetryTranscript ? (
        <TranscriptRetryButton onClick={onRetryTranscript} />
      ) : null}

      {tab === 'performance' ? <PerformanceTab session={session} dimensions={dimensions} /> : null}
      {tab === 'transcript' ? <TranscriptTab session={session} /> : null}
      {tab === 'improvements' ? (
        <ImprovementsTab session={session} dimensions={dimensions} moduleSuggestion={hatchSuggestion} />
      ) : null}
    </div>
  )
}
