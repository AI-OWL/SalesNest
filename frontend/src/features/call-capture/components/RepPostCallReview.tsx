'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Clock,
  FileText,
  Lightbulb,
  Mic,
  Sparkles,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { resolveCallCoachingReportView } from '@/features/call-capture/callCoachingAnalysis'
import {
  buildRepHeaderStatCards,
  improvementBorderClass,
  keyMomentsForRep,
  repOverallScore,
  repScoreColor,
  repSessionHeaderMeta,
  repTrendCharts,
  repTrendCoachingNote,
  resolveRecommendedCourse,
  resolveRepImprovements,
  resolveRepSummary,
  skillTagClass,
  skillsForRep,
  SKILL_SHORT_LABELS,
  trendBarLabel,
  type RepStatCardModel,
} from '@/features/call-capture/repPostCallReviewData'
import {
  callStatExplain,
  SKILL_ICONS,
  talkDistribution,
} from '@/features/call-capture/adminPostCallReviewData'
import { trendLabel, type PostCallDimensionKey } from '@/features/call-capture/postCallReviewData'
import {
  momentStyles,
  momentTypeLabel,
  REPORT_BODY,
  REPORT_CAPTION,
  REPORT_MUTED,
  ReportEmptyState,
  TranscriptRetryButton,
} from '@/features/call-capture/components/callCoachingReportShared'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { CallTranscriptPanel } from '@/features/call-capture/components/CallTranscriptPanel'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type RepTab = 'skills' | 'moments' | 'improve' | 'progress' | 'transcript'

const REP_TABS = [
  { id: 'skills' as const, label: 'Skill scores', icon: BarChart3 },
  { id: 'moments' as const, label: 'My moments', icon: ThumbsUp },
  { id: 'improve' as const, label: 'What to improve', icon: Lightbulb },
  { id: 'progress' as const, label: 'My progress', icon: TrendingUp },
  { id: 'transcript' as const, label: 'Transcript', icon: FileText },
]

function RepStatCard({ card, index }: { card: RepStatCardModel; index: number }) {
  const Icon =
    card.cardType === 'talk_ratio'
      ? Mic
      : card.skillKey
        ? (SKILL_ICONS[card.skillKey] ?? Sparkles)
        : Sparkles

  return (
    <WorkspaceKpiStatisticCard
      title={card.label}
      valueDisplay={card.valueDisplay}
      deltaDisplay={card.deltaLabel}
      tone={card.kpiTone}
      priorDisplay={card.subLabel}
      motionDelayMs={index * 55}
      headerIcon={Icon}
      headerIconShellClassName={card.iconShellClass}
      explain={callStatExplain(card)}
    />
  )
}

function RepSkillIcon({ skillKey, score }: { skillKey: PostCallDimensionKey; score: number }) {
  const Icon = SKILL_ICONS[skillKey] ?? Sparkles
  const color = repScoreColor(score)
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ring-[color:var(--line2)]"
      style={{
        background: `color-mix(in oklab, ${color} 14%, var(--s2))`,
        color,
      }}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  )
}

function HeroHeader({ session, summary }: { session: UnifiedSession; summary: string | null }) {
  const meta = repSessionHeaderMeta(session)
  const overall = repOverallScore(session)
  const metadataParts = [
    meta.company !== meta.clientName ? meta.company : null,
    meta.dealType,
    meta.when,
    meta.duration,
    meta.clientName,
  ].filter(Boolean)

  return (
    <section className="overflow-hidden rounded-[12px] border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s3))] shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
      <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:var(--bt)] text-sn-base font-bold text-[color:var(--blue)]">
            {meta.initials}
          </span>
          <div className="min-w-0">
            <h2 className="text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Your call review</h2>
            <p className={cn('mt-1.5 text-sn-base leading-relaxed', REPORT_BODY)}>{metadataParts.join(' · ')}</p>
          </div>
        </div>

        {overall != null ? (
          <div className="shrink-0 text-right">
            <p className={cn('text-sn-xs font-semibold uppercase tracking-wide', REPORT_CAPTION)}>Overall score</p>
            <p
              className="mt-1 text-[clamp(2.5rem,5vw,3.25rem)] font-semibold leading-none tabular-nums tracking-[-0.04em]"
              style={{ color: repScoreColor(overall) }}
            >
              {overall}
            </p>
          </div>
        ) : null}
      </div>

      {summary ? (
        <div className="border-t border-[color:color-mix(in_oklab,var(--blue)_18%,var(--line2))] bg-[color:var(--s1)] px-6 py-5 sm:px-8">
          <div className="flex gap-3">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <div>
              <p className="text-sn-xs font-semibold text-[color:var(--t1)]">How did your call go?</p>
              <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">{summary}</p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function SkillScoresTab({ session }: { session: UnifiedSession }) {
  const skills = useMemo(() => skillsForRep(session), [session])
  const moments = useMemo(() => keyMomentsForRep(session), [session])
  const talk = useMemo(() => talkDistribution(session), [session])
  const meta = repSessionHeaderMeta(session)
  const winCount = moments.filter((m) => m.type === 'win').length
  const missCount = moments.filter((m) => m.type === 'miss').length

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]">
            <BarChart3 className="size-4 text-[color:var(--blue)]" aria-hidden />
          </span>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">How you scored</h2>
        </div>

        <ul>
          {skills.map((skill, i) => (
            <li
              key={skill.key}
              className={cn(
                'flex items-center gap-3 py-3.5',
                i < skills.length - 1 && 'border-b border-[color:var(--line2)]',
              )}
            >
              <RepSkillIcon skillKey={skill.key} score={skill.score} />
              <span className="w-32 shrink-0 text-sn-sm font-medium text-[color:var(--t1)]">
                {SKILL_SHORT_LABELS[skill.key] ?? skill.label}
              </span>
              <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s1)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, skill.score)}%`,
                    background: repScoreColor(skill.score),
                  }}
                />
              </div>
              <span
                className="w-8 shrink-0 text-right text-sn-sm font-semibold tabular-nums"
                style={{ color: repScoreColor(skill.score) }}
              >
                {skill.score}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-5 border-t border-[color:var(--line2)] pt-5">
          <p className="mb-3 text-sn-xs font-semibold text-[color:var(--t1)]">Talk distribution</p>
          {talk.repPct != null && talk.clientPct != null ? (
            <>
              <div className="flex h-4 overflow-hidden rounded-full">
                <div className="bg-[color:var(--blue)] transition-all" style={{ width: `${talk.repPct}%` }} />
                <div className="bg-[color:var(--g)] transition-all" style={{ width: `${talk.clientPct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-sn-xs font-medium">
                <span className="text-[color:var(--blue)]">You — {talk.repPct}%</span>
                <span className="text-[color:var(--g)]">{meta.clientName} — {talk.clientPct}%</span>
              </div>
            </>
          ) : (
            <p className={cn('text-sn-xs', REPORT_MUTED)}>Talk ratio unavailable for this call.</p>
          )}
        </div>
      </section>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] pb-4">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]">
              <Clock className="size-4 text-[color:var(--blue)]" aria-hidden />
            </span>
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">What happened</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {winCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--gt)] px-2.5 py-1 text-sn-xs font-bold text-[color:var(--g)]">
                {winCount} win{winCount === 1 ? '' : 's'}
              </span>
            ) : null}
            {missCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--rt)] px-2.5 py-1 text-sn-xs font-bold text-[color:var(--r)]">
                {missCount} miss{missCount === 1 ? '' : 'es'}
              </span>
            ) : null}
          </div>
        </div>

        {moments.length ? (
          <ul className="space-y-3">
            {moments.map((moment, i) => {
              const styles = momentStyles(moment.type)
              const Icon = styles.icon
              const isWin = moment.type === 'win'
              const isMiss = moment.type === 'miss'
              return (
                <li
                  key={`${moment.label}-${i}`}
                  className={cn(
                    'rounded-r-lg rounded-l-none border border-[color:var(--line2)] border-l-[3px] p-4',
                    isWin && 'border-l-[color:var(--g)] bg-[color:var(--gt)]',
                    isMiss && 'border-l-[color:var(--r)] bg-[color:var(--rt)]',
                    !isWin && !isMiss && 'border-l-[color:var(--blue)] bg-[color:var(--bt)]',
                  )}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {moment.timestampLabel ? (
                      <span className="font-mono text-sn-xs font-semibold text-[color:var(--t2)]">
                        {moment.timestampLabel}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sn-xs font-bold uppercase tracking-wide',
                        styles.badge,
                      )}
                    >
                      <Icon className="size-3" aria-hidden />
                      {momentTypeLabel(moment.type)}
                    </span>
                  </div>
                  <h3 className="text-sn-sm font-medium text-[color:var(--t1)]">{moment.label}</h3>
                  <p className={cn('mt-1.5 text-sn-xs leading-relaxed', REPORT_BODY)}>
                    {moment.coaching_note || moment.quote}
                  </p>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className={cn('py-10 text-center text-sn-sm', REPORT_MUTED)}>
            Key moments will appear here once analysis is complete.
          </p>
        )}
      </section>
    </div>
  )
}

function MyMomentsTab({ session }: { session: UnifiedSession }) {
  const moments = useMemo(() => keyMomentsForRep(session), [session])
  const wins = moments.filter((m) => m.type === 'win')
  const misses = moments.filter((m) => m.type === 'miss')

  const renderMoment = (moment: (typeof moments)[0], i: number, tone: 'win' | 'miss') => {
    const styles = momentStyles(tone)
    return (
      <li
        key={`${tone}-${moment.label}-${i}`}
        className={cn(
          'rounded-r-lg rounded-l-none border border-[color:var(--line2)] border-l-[3px] p-4',
          tone === 'win' ? 'border-l-[color:var(--g)] bg-[color:var(--gt)]' : 'border-l-[color:var(--r)] bg-[color:var(--rt)]',
        )}
      >
        {moment.timestampLabel ? (
          <span className="font-mono text-sn-xs font-semibold text-[color:var(--t2)]">{moment.timestampLabel}</span>
        ) : null}
        <h3 className="mt-1.5 text-sn-sm font-semibold text-[color:var(--t1)]">{moment.label}</h3>
        <p className={cn('mt-1.5 text-sn-xs leading-relaxed', REPORT_BODY)}>
          {moment.coaching_note || moment.quote}
        </p>
      </li>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--g)_22%,var(--line2))]">
            <ThumbsUp className="size-4 text-[color:var(--g)]" aria-hidden />
          </span>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">What you did well</h2>
        </div>
        {wins.length ? (
          <ul className="space-y-3">{wins.map((m, i) => renderMoment(m, i, 'win'))}</ul>
        ) : (
          <p className={cn('py-8 text-center text-sn-sm', REPORT_MUTED)}>
            Wins from this call will show up here — keep an eye out for strong discovery and clear next steps.
          </p>
        )}
      </section>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]">
            <AlertCircle className="size-4 text-[color:var(--r)]" aria-hidden />
          </span>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Where you slipped</h2>
        </div>
        {misses.length ? (
          <ul className="space-y-3">{misses.map((m, i) => renderMoment(m, i, 'miss'))}</ul>
        ) : (
          <p className={cn('py-8 text-center text-sn-sm', REPORT_MUTED)}>
            No major misses flagged — nice work staying on track.
          </p>
        )}
      </section>
    </div>
  )
}

function ImproveTab({ session }: { session: UnifiedSession }) {
  const skills = useMemo(() => skillsForRep(session), [session])
  const improvements = useMemo(() => resolveRepImprovements(session, skills), [session, skills])
  const course = useMemo(() => resolveRecommendedCourse(session), [session])

  return (
    <div className="space-y-6">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--pu)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--pu)_22%,var(--line2))]">
            <Lightbulb className="size-4 text-[color:var(--pu)]" aria-hidden />
          </span>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">3 things to do differently next call</h2>
        </div>

        <div className="space-y-4">
          {improvements.map((item, i) => (
            <article
              key={`${item.title}-${i}`}
              className={cn(
                'rounded-r-lg rounded-l-none border border-[color:var(--line2)] border-l-[3px] bg-[color:var(--s2)]/40 p-5',
                improvementBorderClass(item.severity),
              )}
            >
              <div className="flex gap-4">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sn-xs font-bold text-[color:var(--t1)] ring-1 ring-[color:var(--line2)]">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{item.title}</h3>
                  <p className={cn('mt-2 text-sn-sm leading-relaxed', REPORT_BODY)}>{item.body}</p>
                  <span
                    className={cn(
                      'mt-3 inline-flex rounded-full border px-2.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                      skillTagClass(item.skillKey, item.severity),
                    )}
                  >
                    {item.skill}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {course ? (
        <section className="flex flex-col gap-4 rounded-xl border border-[color:color-mix(in_oklab,var(--pu)_28%,var(--line2))] bg-[color:var(--put)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--pu)_14%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--pu)_22%,var(--line2))]">
              <BookOpen className="size-5 text-[color:var(--pu)]" aria-hidden />
            </span>
            <div>
              <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{course.name}</h3>
              <p className={cn('mt-1 text-sn-xs', REPORT_MUTED)}>
                Hatch LMS · {course.durationMins} min · assigned by your manager
              </p>
            </div>
          </div>
          <Button
            asChild
            className="shrink-0 rounded-[10px] border-0 bg-[color:var(--pu)] text-white hover:bg-[color:color-mix(in_oklab,var(--pu)_88%,black)]"
          >
            <Link href={course.hatchUrl || '/home/programs'}>Start module</Link>
          </Button>
        </section>
      ) : null}
    </div>
  )
}

function ProgressTab({ session, recentSessions }: { session: UnifiedSession; recentSessions: UnifiedSession[] }) {
  const charts = useMemo(
    () => repTrendCharts(recentSessions.length ? recentSessions : [session], session.id),
    [recentSessions, session],
  )
  const hasHistory = charts.some((c) => c.trend.points.length > 0)

  if (!hasHistory) {
    return (
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col items-center px-6 py-14 text-center')}>
        <TrendingUp className="mb-3 size-8 text-[color:var(--t3)]" aria-hidden />
        <p className="text-sn-base font-medium text-[color:var(--t1)]">Not enough history yet</p>
        <p className={cn('mt-1 max-w-sm text-sn-sm', REPORT_MUTED)}>
          Complete a few more reviewed calls to see how your skills are trending.
        </p>
      </section>
    )
  }

  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
      <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
        <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]">
          <TrendingUp className="size-4 text-[color:var(--blue)]" aria-hidden />
        </span>
        <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Your skill progress — last 5 calls</h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {charts.map((chart) => {
          const max = Math.max(...chart.trend.points.map((p) => p.score), 1)
          const trendUp = chart.trend.trend === 'improving'
          const trendDown = chart.trend.trend === 'declining'
          const olderCount = chart.trend.points.filter((p) => !p.isCurrent).length
          const decliningStreak =
            trendDown && chart.trend.points.length >= 3
              ? chart.trend.points.filter((p, idx, arr) => {
                  if (idx === 0) return false
                  return p.score < arr[idx - 1].score
                }).length + 1
              : 0

          return (
            <div key={chart.key} className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/30 p-4">
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">{chart.label}</h3>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-sn-xs font-semibold',
                    trendUp && 'text-[color:var(--g)]',
                    trendDown && 'text-[color:var(--r)]',
                    !trendUp && !trendDown && 'text-[color:var(--t2)]',
                  )}
                >
                  {trendUp ? <TrendingUp className="size-3.5" /> : trendDown ? <TrendingDown className="size-3.5" /> : null}
                  {trendUp ? '↑ improving' : trendDown ? '↓ declining' : trendLabel(chart.trend.trend)}
                </span>
              </div>
              <p className={cn('mb-4 text-sn-xs', REPORT_MUTED)}>
                {repTrendCoachingNote(chart.trend.trend, decliningStreak)}
              </p>

              <div className="flex items-end justify-center gap-2" style={{ minHeight: '5.5rem' }}>
                {chart.trend.points.map((point, idx) => {
                  let label: string
                  if (point.isCurrent) {
                    label = 'Now'
                  } else {
                    const olderIdx = chart.trend.points.slice(0, idx).filter((p) => !p.isCurrent).length
                    label = trendBarLabel(olderIdx, olderCount, false)
                  }
                  return (
                    <div key={point.sessionId} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className={cn(
                          'w-full max-w-[2.5rem] rounded-t-sm border',
                          point.isCurrent ? 'border-transparent' : 'border-[color:var(--line2)]',
                        )}
                        style={{
                          height: `${Math.max(12, (point.score / max) * 56)}px`,
                          background: point.isCurrent ? chart.color : 'color-mix(in oklab, var(--t3) 35%, var(--s2))',
                          opacity: point.isCurrent ? 1 : 0.85,
                        }}
                      />
                      <span className="text-sn-xs font-bold tabular-nums text-[color:var(--t1)]">{point.score}</span>
                      <span className={cn('text-[9px] font-medium', REPORT_CAPTION)}>{label}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export type RepPostCallReviewProps = {
  session: UnifiedSession
  recentSessions?: UnifiedSession[]
  onRetryTranscript?: () => void
  showTranscriptRetry?: boolean
}

export function RepPostCallReview({
  session,
  recentSessions = [],
  onRetryTranscript,
  showTranscriptRetry = false,
}: RepPostCallReviewProps) {
  const [tab, setTab] = useState<RepTab>('skills')

  const view = resolveCallCoachingReportView(session)
  const skills = useMemo(() => skillsForRep(session), [session])
  const statCards = useMemo(() => buildRepHeaderStatCards(session, skills), [session, skills])
  const summary = useMemo(() => resolveRepSummary(session), [session])
  const repSessions = recentSessions.length ? recentSessions : [session]

  const noTranscript =
    view?.rep.summary === 'No transcript captured.' ||
    (!session.corrected_transcript?.length && !view?.rep.summary)

  if (!view) {
    return (
      <ReportEmptyState
        message="Your call review is not ready yet."
        icon={<Sparkles className="size-5 shrink-0 text-[color:var(--t3)]" aria-hidden />}
      />
    )
  }

  return (
    <div className="space-y-6">
      <HeroHeader session={session} summary={summary} />

      <section
        aria-label="Call highlights"
        className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
      >
        {statCards.map((card, index) => (
          <RepStatCard key={card.key} card={card} index={index} />
        ))}
      </section>

      <div className="border-b border-[color:var(--line2)] pb-1">
        <PageSectionTabBar tabs={REP_TABS} active={tab} onChange={setTab} ariaLabel="Your call review sections" />
      </div>

      {showTranscriptRetry && noTranscript && onRetryTranscript ? (
        <TranscriptRetryButton onClick={onRetryTranscript} />
      ) : null}

      {tab === 'skills' ? <SkillScoresTab session={session} /> : null}
      {tab === 'moments' ? <MyMomentsTab session={session} /> : null}
      {tab === 'improve' ? <ImproveTab session={session} /> : null}
      {tab === 'progress' ? <ProgressTab session={session} recentSessions={repSessions} /> : null}
      {tab === 'transcript' ? (
        <CallTranscriptPanel session={session} variant="rep" repLabel="You" embedded showLegend />
      ) : null}
    </div>
  )
}
