'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  FileText,
  MessageSquare,
  Sparkles,
  Target,
  ThumbsUp,
  TrendingUp,
  Users,
} from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  callOutcomeLabel,
  coachingPriorityClass,
  coachingPriorityLabel,
  coachingScoreColor,
  coachingScoreGrade,
  isRepSpeaker,
  normalizeCoachingScore,
  resolveAdminReportView,
  transcriptTalkStats,
  type CallAdminReportView,
  type CallCoachingKeyMoment,
} from '@/features/call-capture/callCoachingAnalysis'
import { callDurationLabel } from '@/features/call-capture/sessionUtils'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { cn } from '@/lib/utils'
import {
  formatMs,
  InsightBullets,
  momentStyles,
  momentTypeLabel,
  ParticipantChip,
  REPORT_BODY,
  REPORT_CAPTION,
  REPORT_MUTED,
  ReportEmptyState,
  TranscriptRetryButton,
} from '@/features/call-capture/components/callCoachingReportShared'

type AdminTab = 'overview' | 'rep-performance' | 'coaching-plan' | 'transcript'

const ADMIN_TABS = [
  { id: 'overview' as const, label: 'Meeting overview', icon: Users },
  { id: 'rep-performance' as const, label: 'Rep performance', icon: BarChart3 },
  { id: 'coaching-plan' as const, label: 'Coaching plan', icon: Target },
  { id: 'transcript' as const, label: 'Full transcript', icon: FileText },
]

function OverviewTab({
  view,
  session,
  duration,
}: {
  view: CallAdminReportView
  session: UnifiedSession
  duration: string | null
}) {
  const outcome = callOutcomeLabel(view.meeting.call_outcome)
  const priority = coachingPriorityLabel(view.admin.coaching_priority)

  return (
    <div className="space-y-5">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <p className={cn('text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
          Manager report · {view.repName}
        </p>

        {priority ? (
          <span
            className={cn(
              'mb-3 mt-3 inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold',
              coachingPriorityClass(view.admin.coaching_priority),
            )}
          >
            {priority}
          </span>
        ) : null}

        {view.admin.headline ? (
          <p className="mb-2 text-[15px] font-medium italic leading-snug text-[color:var(--t1)]">
            &ldquo;{view.admin.headline}&rdquo;
          </p>
        ) : null}

        {view.admin.summary ? (
          <p className={cn('max-w-3xl text-[14px] leading-relaxed', REPORT_BODY)}>{view.admin.summary}</p>
        ) : null}

        {view.admin.deal_read ? (
          <div className="mt-5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 p-4">
            <p className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Deal read</p>
            <p className={cn('mt-2 text-[13px] leading-relaxed', REPORT_BODY)}>{view.admin.deal_read}</p>
          </div>
        ) : null}

        {outcome ? (
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
            <TrendingUp className="size-3 text-[color:var(--blue)]" aria-hidden />
            {outcome}
          </span>
        ) : null}
      </section>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Meeting summary</h2>
        <p className={cn('mt-2 max-w-3xl text-[13px] leading-relaxed', REPORT_BODY)}>
          {view.meeting.summary || 'No meeting summary available.'}
        </p>

        {view.meeting.participants?.length ? (
          <div className="mt-4">
            <p className={cn('mb-2 text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
              Participants
            </p>
            <div className="flex flex-wrap gap-2">
              {view.meeting.participants.map((p) => (
                <ParticipantChip key={p.name} name={p.name} role={p.role} repName={view.repName} />
              ))}
            </div>
          </div>
        ) : null}

        {view.meeting.key_topics?.length ? (
          <div className="mt-4">
            <p className={cn('mb-2 text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Topics</p>
            <ul className="flex flex-wrap gap-2">
              {view.meeting.key_topics.map((topic) => (
                <li
                  key={topic}
                  className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[12px] text-[color:var(--t1)]"
                >
                  {topic}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {duration ? (
            <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
              <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Duration</dt>
              <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">{duration}</dd>
            </div>
          ) : null}
          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
            <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Segments</dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
              {session.corrected_transcript?.length ?? 0}
            </dd>
          </div>
          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
            <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Rep</dt>
            <dd className="mt-1 truncate text-[13px] font-semibold text-[color:var(--t1)]">{view.repName}</dd>
          </div>
        </dl>
      </section>

      {view.admin.manager_takeaways?.length ? (
        <InsightBullets title="Manager takeaways" items={view.admin.manager_takeaways} tone="neutral" />
      ) : null}
    </div>
  )
}

function RepPerformanceTab({
  view,
  duration,
  talk,
}: {
  view: CallAdminReportView
  duration: string | null
  talk: ReturnType<typeof transcriptTalkStats>
}) {
  const score = normalizeCoachingScore(view.rep.overall_score)
  const grade = score != null ? coachingScoreGrade(score) : null

  return (
    <div className="space-y-5">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden p-0')}>
        <div className="border-b border-[color:var(--line2)] p-5 sm:p-6">
          <p className={cn('mb-3 text-[11px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
            {view.repName}&rsquo;s scorecard
          </p>
          {score != null && grade ? (
            <div className="mb-3 flex items-baseline gap-3">
              <span
                className="text-[clamp(2.5rem,6vw,3.5rem)] font-semibold leading-none tabular-nums"
                style={{ color: coachingScoreColor(score) }}
              >
                {score}
              </span>
              <span className="text-[2rem] font-semibold leading-none tabular-nums" style={{ color: coachingScoreColor(score) }}>
                {grade}
              </span>
            </div>
          ) : null}
          {view.rep.summary ? (
            <p className={cn('max-w-3xl text-[13px] leading-relaxed', REPORT_BODY)}>{view.rep.summary}</p>
          ) : null}

          <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {duration ? (
              <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
                <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Duration</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">{duration}</dd>
              </div>
            ) : null}
            {talk.repTurns > 0 ? (
              <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
                <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Rep turns</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">{talk.repTurns}</dd>
              </div>
            ) : null}
            {talk.talkPercent != null ? (
              <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
                <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Talk ratio</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">{talk.talkPercent}%</dd>
              </div>
            ) : null}
            {view.rep.objection_handling?.grade ? (
              <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2.5 text-center">
                <dt className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Objections</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {view.rep.objection_handling.grade}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {view.rep.dimension_scores?.length ? (
          <div className="grid gap-px bg-[color:var(--line2)] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {view.rep.dimension_scores.map((dim) => (
              <div key={dim.key} className="bg-[color:var(--s3)] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[color:var(--t1)]">{dim.label}</span>
                  <span className="text-[13px] font-bold tabular-nums" style={{ color: coachingScoreColor(dim.score) }}>
                    {dim.score}
                  </span>
                </div>
                <div className="mb-2 h-1 overflow-hidden rounded-full bg-[color:var(--s2)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, dim.score)}%`, background: coachingScoreColor(dim.score) }}
                  />
                </div>
                <p className={cn('text-[11px] leading-snug', REPORT_MUTED)}>{dim.insight}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {view.rep.key_moments?.length ? (
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Key moments — {view.repName}</h2>
          <div className="mt-4 flex flex-col gap-3">
            {view.rep.key_moments.map((moment, i) => {
              const styles = momentStyles(moment.type as CallCoachingKeyMoment['type'])
              const Icon = styles.icon
              return (
                <article
                  key={`${moment.label}-${i}`}
                  className={cn(
                    'rounded-lg border border-[color:var(--line2)] border-l-[3px] bg-[color:var(--s2)]/50 p-4',
                    styles.border,
                  )}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', styles.badge)}>
                      <Icon className="size-3" aria-hidden />
                      {momentTypeLabel(moment.type as CallCoachingKeyMoment['type'])}
                    </span>
                    <span className="text-[12px] font-semibold text-[color:var(--t1)]">{moment.label}</span>
                  </div>
                  {moment.quote ? (
                    <p className={cn('text-[12px] italic leading-relaxed', REPORT_BODY)}>&ldquo;{moment.quote}&rdquo;</p>
                  ) : null}
                  {moment.coaching_note ? (
                    <p className={cn('mt-2 text-[12px] leading-relaxed', REPORT_MUTED)}>{moment.coaching_note}</p>
                  ) : null}
                </article>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function CoachingPlanTab({ view, session }: { view: CallAdminReportView; session: UnifiedSession }) {
  return (
    <div className="space-y-5">
      <InsightBullets
        title={`Strengths to reinforce with ${view.repName}`}
        items={view.admin.rep_strengths_to_reinforce ?? view.rep.strengths ?? []}
        tone="success"
      />
      <InsightBullets
        title={`Gaps for your next 1:1 with ${view.repName}`}
        items={view.admin.rep_gaps_for_1on1 ?? view.rep.improvements ?? []}
        tone="warning"
      />
      {view.admin.recommended_manager_actions?.length ? (
        <InsightBullets title="Recommended manager actions" items={view.admin.recommended_manager_actions} tone="neutral" />
      ) : null}

      {view.rep.objection_handling?.notes || (view.rep.objection_handling?.objections?.length ?? 0) > 0 ? (
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">{view.repName}&rsquo;s objection handling</h2>
          {view.rep.objection_handling?.notes ? (
            <p className={cn('mt-2 text-[13px] leading-relaxed', REPORT_BODY)}>{view.rep.objection_handling.notes}</p>
          ) : null}
          {view.rep.objection_handling?.objections?.length ? (
            <ul className="mt-4 space-y-3">
              {view.rep.objection_handling.objections.map((obj, i) => (
                <li key={`${obj.objection}-${i}`} className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/40 p-4">
                  <div className="flex items-start gap-2">
                    {obj.overcome ? (
                      <ThumbsUp className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
                    ) : (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
                    )}
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[color:var(--t1)]">&ldquo;{obj.objection}&rdquo;</p>
                      {obj.rep_response ? (
                        <p className={cn('mt-2 text-[12px]', REPORT_BODY)}>
                          <span className={cn('font-medium', REPORT_MUTED)}>{view.repName} said: </span>
                          {obj.rep_response}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {session.tactical_corrections?.length ? (
        <section className="rounded-[12px] border border-amber-500/20 bg-amber-500/5 p-5">
          <h2 className="text-[13px] font-semibold text-amber-200">Lines to coach — {view.repName}</h2>
          <ul className="mt-4 space-y-4">
            {session.tactical_corrections.map((t, i) => (
              <li key={i} className="rounded-lg border border-amber-500/15 bg-[color:var(--s2)]/30 p-4 text-[12px]">
                <p className="font-medium text-[color:var(--t1)]">&ldquo;{t.passage}&rdquo;</p>
                <p className={cn('mt-2', REPORT_BODY)}>{t.issue}</p>
                <p className="mt-2 text-emerald-300">
                  <span className="font-semibold">Coach them to say: </span>
                  {t.better_approach}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function AdminTranscriptTab({ view, session }: { view: CallAdminReportView; session: UnifiedSession }) {
  const lines = session.corrected_transcript ?? []
  const speakerCtx = { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }

  return (
    <div className="space-y-5">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
        <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Full meeting transcript</h2>
        <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>
          All participants · {lines.length} segments · {view.repName}&rsquo;s lines highlighted
        </p>
        {lines.length ? (
          <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/40 p-4 text-[12px]">
            {lines.map((line, i) => {
              const isRep = isRepSpeaker(line.speaker, speakerCtx)
              return (
                <li
                  key={`${line.start_ms}-${i}`}
                  className={cn(
                    'flex gap-2 rounded-md px-2 py-1.5',
                    isRep ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]' : '',
                  )}
                >
                  <span className={cn('shrink-0 font-mono text-[10px]', REPORT_CAPTION)}>{formatMs(line.start_ms)}</span>
                  <span className={cn('shrink-0 font-medium', isRep ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]')}>
                    {line.speaker}:
                  </span>
                  <span className={REPORT_BODY}>{line.text}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className={cn('mt-4 text-[13px]', REPORT_MUTED)}>No transcript available.</p>
        )}
      </section>

      {session.transcript_corrections?.length ? (
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Transcript corrections</h2>
          <ul className="mt-3 space-y-3">
            {session.transcript_corrections.map((c, i) => (
              <li key={i} className="rounded-lg bg-[color:var(--s2)] px-3 py-2 text-[12px]">
                {c.start_ms != null ? (
                  <span className={cn('mr-2 font-mono text-[10px]', REPORT_CAPTION)}>{formatMs(c.start_ms)}</span>
                ) : null}
                <span className={cn('line-through', REPORT_MUTED)}>{c.original}</span>
                <span className={cn('mx-2', REPORT_CAPTION)}>→</span>
                <span className="text-[color:var(--t1)]">{c.corrected}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
        <h2 className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
          <MessageSquare className="size-4 text-[color:var(--blue)]" aria-hidden />
          Rep notes to manager
        </h2>
        {session.rep_feedback?.trim() ? (
          <p className={cn('mt-2 text-[13px] leading-relaxed', REPORT_BODY)}>{session.rep_feedback}</p>
        ) : (
          <p className={cn('mt-2 text-[13px] italic', REPORT_MUTED)}>
            {session.state === 'RELEASED_TO_ADMIN'
              ? 'No additional notes from the rep.'
              : `${view.repName} has not released this call or added manager notes yet.`}
          </p>
        )}
        {session.released_at ? (
          <p className={cn('mt-3 text-[11px]', REPORT_CAPTION)}>
            Released {new Date(session.released_at).toLocaleString()}
          </p>
        ) : null}
      </section>
    </div>
  )
}

type CallCoachingAdminReportProps = {
  session: UnifiedSession
  onRetryTranscript?: () => void
  showTranscriptRetry?: boolean
}

export function CallCoachingAdminReport({
  session,
  onRetryTranscript,
  showTranscriptRetry = false,
}: CallCoachingAdminReportProps) {
  const [tab, setTab] = useState<AdminTab>('overview')
  const view = resolveAdminReportView(session)
  const duration = callDurationLabel(session)
  const talk = transcriptTalkStats(session)
  const noTranscript =
    view?.rep.summary === 'No transcript captured.' || view?.meeting.summary === 'No transcript captured.'

  if (!view) {
    return (
      <ReportEmptyState
        message="Manager report is not ready yet."
        icon={<ClipboardList className="size-5 shrink-0 text-[color:var(--t3)]" aria-hidden />}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-4 py-3">
        <p className="flex items-center gap-2 text-[12px] font-semibold text-[color:var(--blue)]">
          <Sparkles className="size-3.5" aria-hidden />
          Manager coaching report
        </p>
        <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>
          Review the full meeting, {view.repName}&rsquo;s performance, and plan your next 1:1. The rep sees their own
          private coaching view — not this manager brief.
        </p>
      </div>

      <div className="border-b border-[color:var(--line2)] pb-1">
        <PageSectionTabBar tabs={ADMIN_TABS} active={tab} onChange={setTab} ariaLabel="Manager call coaching report" />
      </div>

      {showTranscriptRetry && noTranscript && onRetryTranscript ? (
        <TranscriptRetryButton onClick={onRetryTranscript} />
      ) : null}

      {tab === 'overview' ? <OverviewTab view={view} session={session} duration={duration} /> : null}
      {tab === 'rep-performance' ? <RepPerformanceTab view={view} duration={duration} talk={talk} /> : null}
      {tab === 'coaching-plan' ? <CoachingPlanTab view={view} session={session} /> : null}
      {tab === 'transcript' ? <AdminTranscriptTab view={view} session={session} /> : null}
    </div>
  )
}
