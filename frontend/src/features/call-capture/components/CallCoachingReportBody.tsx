'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { BLUE_TEXT, DIVIDER, EDGE, ROW_HOVER, scoreTone, TEXT_LINK } from '@/components/overview/huddleUi'
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis'
import {
  callOutcomeLabel,
  isRepSpeaker,
  normalizeCoachingScore,
  resolveCallCoachingReportView,
  type CallCoachingKeyMoment,
} from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { callCoachingScore, callInsightTitle, callIssue, formatCallWhen } from '@/features/call-capture/sessionUtils'
import { GREEN, INK, MUTED, Pill, ScorePill, SECTION_LABEL, SURFACE, WELL } from '@/features/call-review/ui'
import { cn, noHyphens } from '@/lib/utils'

const BODY = cn('text-[13px] leading-relaxed', INK)
const TRANSCRIPT_PREVIEW = 6

const MOMENT: Record<CallCoachingKeyMoment['type'], { label: string; tone: string }> = {
  win: { label: 'Went well', tone: GREEN },
  miss: { label: 'Missed', tone: OVERVIEW_PILL.red },
  tip: { label: 'Tip', tone: OVERVIEW_PILL.blue },
}

const clean = (items?: string[] | null) => (Array.isArray(items) ? items.map(noHyphens).filter(Boolean) : [])

function clock(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function ReviewCard({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={cn(SURFACE, 'gap-3 p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={cn('text-[15px] font-medium leading-snug', INK)}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Bullets({ items, icon }: { items: string[]; icon?: ReactNode }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className={cn('flex gap-2.5', BODY)}>
          {icon ?? <span className="mt-[8px] size-1 shrink-0 rounded-full bg-[color:var(--t2)]" aria-hidden />}
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Quote({ text }: { text: string }) {
  return <blockquote className={cn('rounded-lg px-3 py-2', WELL, BODY)}>“{noHyphens(text).replace(/^["“]|["”]$/g, '')}”</blockquote>
}

function Bar({ value, tone }: { value: number; tone: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]" aria-hidden>
      <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

type Line = UnifiedSession['corrected_transcript'][number]

/** One call review for managers and reps. Sections only appear when the call has that data. */
export function CallCoachingReportBody({
  session,
  isAdmin,
  recent,
  aside,
}: {
  session: UnifiedSession
  isAdmin: boolean
  recent: UnifiedSession[]
  aside?: ReactNode
}) {
  const [fullTranscript, setFullTranscript] = useState(false)
  const view = resolveCallCoachingReportView(session)
  const issue = callIssue(session)
  const rep = issue ? {} : view?.rep ?? {}
  const meeting = issue ? {} : view?.meeting ?? {}
  const manager = isAdmin && !issue ? session.ai_analysis?.admin_coaching : undefined

  const summary = noHyphens(meeting.summary || rep.summary)
  const coaching = noHyphens(rep.summary)
  const outcome = meeting.call_outcome || rep.call_outcome
  const topics = clean(meeting.key_topics)
  const strengths = clean(rep.strengths?.length ? rep.strengths : manager?.rep_strengths_to_reinforce)
  const improvements = clean(rep.improvements?.length ? rep.improvements : manager?.rep_gaps_for_1on1)
  const nextSteps = clean(rep.next_steps)
  const talkTrack = noHyphens(rep.talk_track_for_next_call)
  const managerNotes = clean([...(manager?.manager_takeaways ?? []), ...(manager?.recommended_manager_actions ?? [])])
  const moments = (rep.key_moments ?? []).filter((m) => m?.label || m?.quote)
  const objections = (rep.objection_handling?.objections ?? []).filter((o) => o?.objection)
  const objectionNotes = noHyphens(rep.objection_handling?.notes)
  const fixes = issue ? [] : (session.tactical_corrections ?? []).filter((f) => f?.better_approach)
  const skills = (rep.dimension_scores ?? []).flatMap((d) => {
    const score = normalizeCoachingScore(d?.score)
    return score == null ? [] : [{ ...d, score }]
  })
  const score = callCoachingScore(session)

  const lines: Line[] = session.corrected_transcript?.length
    ? session.corrected_transcript
    : ((session.raw_transcript ?? []) as Line[]).filter((l) => typeof l?.text === 'string')
  const speakers = { repName: session.ai_analysis?.rep_name || session.sales_rep_name, repSpeakerLabels: view?.repSpeakerLabels }
  const repName = session.sales_rep_name || 'Rep'
  const words = (l: Line) => (l.text ?? '').split(/\s+/).length
  const total = lines.reduce((n, l) => n + words(l), 0)
  const mine = lines.reduce((n, l) => n + (isRepSpeaker(l.speaker, speakers) ? words(l) : 0), 0)
  // Zero usually means we could not match the rep to a speaker.
  const share = mine && mine < total ? Math.round((mine / total) * 100) : null
  const people = (meeting.participants ?? []).map((p) => p?.name).filter(Boolean)
  const others = recent.filter((s) => s.id !== session.id && callCoachingScore(s) != null).slice(0, 5)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <ReviewCard
          title="What happened"
          aside={outcome && outcome !== 'unclear' ? <Pill>{noHyphens(callOutcomeLabel(outcome))}</Pill> : null}
        >
          <p className={cn('max-w-[75ch] text-[14px] leading-relaxed', INK)}>
            {issue?.reason || summary || coaching || 'There is no summary for this call. The transcript below has the full conversation.'}
          </p>
          {issue ? <p className={cn('text-[13px]', MUTED)}>{issue.next}</p> : null}
          {summary && coaching && coaching !== summary ? <p className={cn('max-w-[75ch]', BODY)}>{coaching}</p> : null}
          {topics.length ? (
            <div className="flex flex-wrap gap-1.5">
              {topics.map((t) => <Pill key={t} className="whitespace-normal">{t}</Pill>)}
            </div>
          ) : null}
          {people.length ? <p className={cn('text-[12px]', MUTED)}>On the call: {people.join(', ')}</p> : null}
        </ReviewCard>

        {strengths.length || improvements.length ? (
          <div className={cn('grid gap-4', strengths.length && improvements.length && 'md:grid-cols-2')}>
            {strengths.length ? (
              <ReviewCard title="What went well">
                <Bullets items={strengths} icon={<Check className="mt-[3px] size-3.5 shrink-0 text-[color:var(--g)]" aria-hidden />} />
              </ReviewCard>
            ) : null}
            {improvements.length ? (
              <ReviewCard title="What to improve">
                <Bullets items={improvements} icon={<ArrowUpRight className="mt-[3px] size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />} />
              </ReviewCard>
            ) : null}
          </div>
        ) : null}

        {moments.length ? (
          <ReviewCard title="Key moments">
            <ul className={DIVIDER}>
              {moments.map((m, i) => {
                const look = MOMENT[m.type] ?? MOMENT.tip
                return (
                  <li key={i} className="space-y-2 py-4 first:pt-1 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={look.tone}>{look.label}</Pill>
                      <h3 className={cn('text-[14px] font-medium', INK)}>{noHyphens(m.label)}</h3>
                    </div>
                    {m.quote ? <Quote text={m.quote} /> : null}
                    {m.coaching_note ? <p className={cn('text-[13px] leading-relaxed', MUTED)}>{noHyphens(m.coaching_note)}</p> : null}
                  </li>
                )
              })}
            </ul>
          </ReviewCard>
        ) : null}

        {objections.length || objectionNotes ? (
          <ReviewCard title="Objections">
            {objectionNotes ? <p className={BODY}>{objectionNotes}</p> : null}
            {objections.length ? (
              <ul className={DIVIDER}>
                {objections.map((o, i) => (
                  <li key={i} className="space-y-2 py-4 first:pt-1 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={o.overcome ? GREEN : OVERVIEW_PILL.amber}>{o.overcome ? 'Handled' : 'Not handled'}</Pill>
                      <h3 className={cn('text-[14px] font-medium', INK)}>{noHyphens(o.objection)}</h3>
                    </div>
                    {o.rep_response ? <Quote text={o.rep_response} /> : null}
                    {o.better_response ? (
                      <p className={BODY}><span className={cn('font-medium', BLUE_TEXT)}>Try saying: </span>{noHyphens(o.better_response)}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </ReviewCard>
        ) : null}

        {fixes.length ? (
          <ReviewCard title="Better ways to say it">
            <ul className={DIVIDER}>
              {fixes.map((f, i) => (
                <li key={i} className="space-y-2 py-4 first:pt-1 last:pb-0">
                  {f.passage ? <Quote text={f.passage} /> : null}
                  {f.issue ? <p className={cn('text-[13px] leading-relaxed', MUTED)}>{noHyphens(f.issue)}</p> : null}
                  <p className={BODY}><span className={cn('font-medium', BLUE_TEXT)}>Try saying: </span>{noHyphens(f.better_approach)}</p>
                </li>
              ))}
            </ul>
          </ReviewCard>
        ) : null}

        {lines.length ? (
          <ReviewCard
            title="Transcript"
            aside={
              lines.length > TRANSCRIPT_PREVIEW ? (
                <button type="button" className={TEXT_LINK} aria-expanded={fullTranscript} onClick={() => setFullTranscript((v) => !v)}>
                  {fullTranscript ? 'Show less' : `Show all ${lines.length} lines`}
                </button>
              ) : null
            }
          >
            <ol className={cn('space-y-3', fullTranscript && 'sn-v3-scrollbar max-h-[560px] overflow-y-auto pr-2')}>
              {(fullTranscript ? lines : lines.slice(0, TRANSCRIPT_PREVIEW)).map((l, i) => {
                const own = isRepSpeaker(l.speaker, speakers)
                return (
                  <li key={i} className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[150px_minmax(0,1fr)]">
                    <p className="flex min-w-0 gap-2 text-[12px] leading-5 sm:flex-col sm:gap-0">
                      <span className={cn('truncate font-medium', own ? BLUE_TEXT : INK)}>{own ? (isAdmin ? repName : 'You') : l.speaker || 'Speaker'}</span>
                      {l.start_ms != null ? <span className={cn('tabular-nums', MUTED)}>{clock(l.start_ms)}</span> : null}
                    </p>
                    <p className={BODY}>{noHyphens(l.text)}</p>
                  </li>
                )
              })}
            </ol>
          </ReviewCard>
        ) : null}
      </div>

      <aside className="flex min-w-0 flex-col gap-4">
        {score != null ? (
          <ReviewCard title="Score" aside={<Pill tone={scoreTone(score).pill}>{scoreTone(score).label}</Pill>}>
            <p className={cn('text-[13px]', MUTED)}>
              <span className={cn('text-[24px] font-medium tabular-nums leading-none', scoreTone(score).text)}>{score}</span> / 100
              {session.manager_score != null ? ' · set by manager' : ''}
            </p>
            {skills.length ? (
              <ul className={cn('space-y-3.5 border-t pt-4', EDGE)}>
                {skills.map((s) => (
                  <li key={s.key || s.label} className="space-y-1.5">
                    <div className="flex justify-between gap-3 text-[13px]">
                      <span className={INK}>{noHyphens(s.label || s.key.replace(/_/g, ' '))}</span>
                      <span className={cn('font-medium tabular-nums', scoreTone(s.score).text)}>{s.score}</span>
                    </div>
                    <Bar value={s.score} tone={scoreTone(s.score).bar} />
                    {s.insight ? <p className={cn('text-[12px] leading-relaxed', MUTED)}>{noHyphens(s.insight)}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn('text-[12px]', MUTED)}>This call has an overall score only. Individual skills were not scored.</p>
            )}
          </ReviewCard>
        ) : null}

        {share != null ? (
          <ReviewCard title="Share of the conversation">
            <Bar value={share} tone="bg-[color:var(--blue)]" />
            <div className="flex justify-between gap-3 text-[12px] tabular-nums">
              <span className={BLUE_TEXT}>{isAdmin ? repName : 'You'} {share}%</span>
              <span className={MUTED}>Others {100 - share}%</span>
            </div>
          </ReviewCard>
        ) : null}

        {nextSteps.length || talkTrack ? (
          <ReviewCard title="Next steps">
            {nextSteps.length ? <Bullets items={nextSteps} /> : null}
            {talkTrack ? (
              <div className="space-y-1.5">
                <p className={SECTION_LABEL}>How to open the next call</p>
                <Quote text={talkTrack} />
              </div>
            ) : null}
          </ReviewCard>
        ) : null}

        {managerNotes.length ? (
          <ReviewCard title="For your 1:1" aside={manager?.coaching_priority === 'high' ? <Pill tone={OVERVIEW_PILL.amber}>High priority</Pill> : null}>
            <Bullets items={managerNotes} />
          </ReviewCard>
        ) : null}

        {session.rep_feedback ? <ReviewCard title={isAdmin ? `Note from ${repName}` : 'Your note'}><p className={cn(BODY, 'whitespace-pre-line')}>{session.rep_feedback}</p></ReviewCard> : null}
        {session.manager_coaching_notes ? <ReviewCard title="Manager notes"><p className={cn(BODY, 'whitespace-pre-line')}>{session.manager_coaching_notes}</p></ReviewCard> : null}

        {aside}

        {others.length ? (
          <ReviewCard title={isAdmin ? `Other calls by ${repName}` : 'Your other calls'}>
            <ul className="-mx-2">
              {others.map((s) => (
                <li key={s.id}>
                  <Link href={`/home/call-insights/${s.id}`} className={cn('flex items-center justify-between gap-3 rounded-lg p-2', ROW_HOVER)}>
                    <span className="min-w-0">
                      <span className={cn('block truncate text-[13px]', INK)}>{callInsightTitle(s)}</span>
                      <span className={cn('block text-[12px]', MUTED)}>{formatCallWhen(s.started_at || s.ended_at)}</span>
                    </span>
                    <ScorePill score={callCoachingScore(s)} />
                  </Link>
                </li>
              ))}
            </ul>
          </ReviewCard>
        ) : null}
      </aside>
    </div>
  )
}
