'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, ClipboardList, Loader2, RefreshCw, Search } from 'lucide-react'
import { LibraryCourseSearchInput } from '@/components/library/LibraryCourseListToolbar'
import { DIVIDER, EDGE, InlineError, Pager, PRIMARY_BTN, QUIET_BTN, ROW_HOVER, scoreTone, TEXT_LINK } from '@/components/overview/huddleUi'
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis'
import { EmptyState, FilterChip, GREEN, INK, joined, MUTED, Pill, ScorePill, SURFACE, TD, TH, WELL } from '@/features/call-review/ui'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { syncMyRecallCalls } from '@/features/call-capture/api'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import {
  callCoachingScore,
  callCoachingSummaryPreview,
  callDurationLabel,
  callInsightProviderId,
  callInsightTitle,
  callIssue,
  filterActionableCallInsights,
  formatCallWhen,
  sortCallInsightsNewestFirst,
} from '@/features/call-capture/sessionUtils'
import { listPendingReviewSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 15

type Group = 'ready' | 'active' | 'missed'

const GROUPS: { id: Group; label: string }[] = [
  { id: 'ready', label: 'Ready to review' },
  { id: 'active', label: 'In progress' },
  { id: 'missed', label: 'Not captured' },
]

const groupOf = (s: UnifiedSession): Group =>
  s.state === 'LIVE' || s.state === 'PROCESSING' ? 'active' : callIssue(s)?.kind === 'missed' ? 'missed' : 'ready'

export function callSource(s: UnifiedSession) {
  const id = callInsightProviderId(s)
  return id ? callCaptureProviderMeta(id).label : 'Call'
}

export function CallStatus({ session }: { session: UnifiedSession }) {
  if (groupOf(session) === 'active') {
    return (
      <Pill tone={OVERVIEW_PILL.blue}>
        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden />
        {session.state === 'LIVE' ? 'In call' : 'Processing'}
      </Pill>
    )
  }
  const issue = callIssue(session)
  if (issue) return issue.kind === 'missed' ? <Pill tone={OVERVIEW_PILL.amber}>Not captured</Pill> : <Pill>Not scored</Pill>
  return session.state === 'RELEASED_TO_ADMIN' ? <Pill>Shared with manager</Pill> : <Pill tone={GREEN}>Ready to review</Pill>
}

function describe(s: UnifiedSession) {
  const group = groupOf(s)
  const issue = callIssue(s)
  return {
    href: `/home/call-insights/${s.id}`,
    title: callInsightTitle(s),
    note: group === 'active' ? (s.state === 'LIVE' ? 'The notetaker is on this call' : 'Preparing the summary') : issue?.short ?? callCoachingSummaryPreview(s),
    when: formatCallWhen(s.started_at || s.ended_at),
    source: joined(callSource(s), callDurationLabel(s)),
    score: group === 'active' ? null : callCoachingScore(s),
    action: group === 'active' ? null : issue ? 'Details' : 'Review',
  }
}

export function CallCoachingReviewsPanel() {
  const router = useRouter()
  const { getToken, role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [sessions, setSessions] = useState<UnifiedSession[] | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Group | null>(null)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setRefreshing(true)
    try {
      // A failed sync should not hide calls we already have.
      await syncMyRecallCalls({ token }).catch(() => null)
      const res = await listPendingReviewSessions({ token })
      setSessions(sortCallInsightsNewestFirst(filterActionableCallInsights(res.sessions)))
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setRefreshing(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(() => {
    const c = { ready: 0, active: 0, missed: 0 }
    for (const s of sessions ?? []) c[groupOf(s)] += 1
    return c
  }, [sessions])
  const hasActive = counts.active > 0

  useEffect(() => {
    if (!hasActive) return
    const timer = setInterval(() => void load(), 12_000)
    return () => clearInterval(timer)
  }, [hasActive, load])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (sessions ?? [])
      .filter((s) => !filter || groupOf(s) === filter)
      .map((s) => ({ s, ...describe(s) }))
      .filter((r) => !q || [r.title, r.s.client_name, r.note, r.source, r.s.sales_rep_name].join(' ').toLowerCase().includes(q))
  }, [sessions, filter, search])

  const pick = (next: Group | null) => {
    setFilter(next)
    setPage(1)
  }

  const error = failed ? <InlineError message="Couldn't load calls." onRetry={() => void load()} /> : null

  if (!sessions) {
    return (
      <div className="px-4 pb-10 sm:px-7">
        {error ?? <div className="sn-sk h-64 rounded-[14px]" aria-busy="true" aria-label="Loading calls" />}
      </div>
    )
  }

  const scores = sessions.map(callCoachingScore).filter((n): n is number => n != null)
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)))
  const shown = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 sm:px-7">
      {error}
      {!sessions.length ? (
        <EmptyState icon={ClipboardList} title={CALL_CAPTURE_REVIEW.emptyTitle} text={CALL_CAPTURE_REVIEW.emptyBody}>
          <button type="button" className={QUIET_BTN} disabled={refreshing} onClick={() => void load()}>Check again</button>
          <Link href="/settings/integrations?tab=call-capture" className={PRIMARY_BTN}>{CALL_CAPTURE_REVIEW.linkCta}</Link>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter calls">
              <FilterChip on={!filter} count={sessions.length} onClick={() => pick(null)}>All calls</FilterChip>
              {GROUPS.filter((g) => counts[g.id] || filter === g.id).map((g) => (
                <FilterChip key={g.id} on={filter === g.id} count={counts[g.id]} dot={g.id === 'missed' ? 'amber' : undefined} onClick={() => pick(g.id)}>
                  {g.label}
                </FilterChip>
              ))}
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {avg != null ? (
                <p className={cn(SURFACE, 'h-8 w-auto flex-row items-center gap-2 rounded-lg px-3 text-[13px]', MUTED)}>
                  Avg score <span className={cn('font-medium tabular-nums', scoreTone(avg).text)}>{avg}</span>
                </p>
              ) : null}
              <LibraryCourseSearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v)
                  setPage(1)
                }}
                placeholder="Search calls"
                className="h-8 flex-1 rounded-lg shadow-none sm:w-52"
              />
              <button type="button" className={QUIET_BTN} disabled={refreshing} onClick={() => void load()}>
                <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin motion-reduce:animate-none')} aria-hidden />
                Refresh
              </button>
            </div>
          </div>

          {!rows.length ? (
            <EmptyState icon={Search} title={search.trim() ? 'No calls match your search' : 'No calls here right now'}>
              <button type="button" className={QUIET_BTN} onClick={() => { setSearch(''); pick(null) }}>Show all calls</button>
            </EmptyState>
          ) : (
            <div className={SURFACE}>
              <table className="hidden w-full table-fixed lg:table">
                <thead className={cn('border-b', EDGE, WELL)}>
                  <tr>
                    <th scope="col" className={TH}>Call</th>
                    {isAdmin ? <th scope="col" className={cn(TH, 'w-[13%]')}>Rep</th> : null}
                    <th scope="col" className={cn(TH, 'w-[18%]')}>When</th>
                    <th scope="col" className={cn(TH, 'w-[176px]')}>Status</th>
                    <th scope="col" className={cn(TH, 'w-[100px]')}>Score</th>
                    <th scope="col" className={cn(TH, 'w-[110px] text-right')}>Action</th>
                  </tr>
                </thead>
                <tbody className={DIVIDER}>
                  {shown.map((r) => (
                    <tr key={r.s.id} className={r.action ? cn(ROW_HOVER, 'cursor-pointer') : undefined} onClick={r.action ? () => router.push(r.href) : undefined}>
                      <td className={TD}>
                        <p className={cn('truncate text-[14px] font-medium', INK)}>{r.title}</p>
                        {r.note ? <p className={cn('truncate text-[12px]', MUTED)}>{r.note}</p> : null}
                      </td>
                      {isAdmin ? <td className={cn(TD, 'truncate text-[13px]', INK)}>{r.s.sales_rep_name ?? 'Rep'}</td> : null}
                      <td className={TD}>
                        <p className={cn('truncate text-[13px] tabular-nums', INK)}>{r.when || 'No date'}</p>
                        <p className={cn('truncate text-[12px] tabular-nums', MUTED)}>{r.source}</p>
                      </td>
                      <td className={TD}><CallStatus session={r.s} /></td>
                      <td className={TD}><ScorePill score={r.score} /></td>
                      <td className={cn(TD, 'text-right')}>
                        {r.action ? (
                          <Link href={r.href} className={TEXT_LINK} aria-label={`${r.action}: ${r.title}`} onClick={(e) => e.stopPropagation()}>
                            {r.action} <ArrowRight className="size-3.5" aria-hidden />
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className={cn(DIVIDER, 'lg:hidden')}>
                {shown.map((r) => {
                  const body = (
                    <>
                      <span className="flex w-full items-center justify-between gap-3">
                        <span className={cn('truncate text-[14px] font-medium', INK)}>{r.title}</span>
                        {r.score != null ? <ScorePill score={r.score} /> : null}
                      </span>
                      {r.note ? <span className={cn('line-clamp-2 text-[13px]', INK)}>{r.note}</span> : null}
                      <span className={cn('text-[12px]', MUTED)}>{joined(isAdmin && r.s.sales_rep_name, r.when, r.source)}</span>
                      <CallStatus session={r.s} />
                    </>
                  )
                  const cls = 'flex w-full flex-col items-start gap-1.5 p-4 text-left'
                  return (
                    <li key={r.s.id}>
                      {r.action ? <Link href={r.href} className={cn(ROW_HOVER, cls)}>{body}</Link> : <div className={cls}>{body}</div>}
                    </li>
                  )
                })}
              </ul>
              {rows.length > PAGE_SIZE ? (
                <div className={cn('border-t px-5 py-2.5', EDGE)}>
                  <Pager label="Call pages" page={safePage} pageSize={PAGE_SIZE} total={rows.length} onChange={setPage} />
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  )
}
