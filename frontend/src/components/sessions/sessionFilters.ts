import type { Session } from '@/lib/types/sessions'
import { isThisWeek } from './sessionDates'

export type SessionTabId = 'all' | 'week' | 'needs' | 'high'

export function filterSessionsByTab(sessions: Session[], tab: SessionTabId): Session[] {
  switch (tab) {
    case 'all':
      return sessions
    case 'week':
      return sessions.filter((s) => isThisWeek(s.completedAt))
    case 'needs':
      return sessions.filter(
        (s) => s.status === 'needs_review' || (s.score > 0 && s.score < 60),
      )
    case 'high':
      return sessions.filter((s) => s.score >= 80)
    default:
      return sessions
  }
}

export function filterSessionsBySearch(sessions: Session[], q: string): Session[] {
  const t = q.trim().toLowerCase()
  if (!t) return sessions
  return sessions.filter(
    (s) =>
      s.rep.name.toLowerCase().includes(t) || s.moduleTitle.toLowerCase().includes(t),
  )
}

export type SessionSortId = 'newest' | 'score_high' | 'score_low' | 'rep'

export function sortSessions(sessions: Session[], sort: SessionSortId): Session[] {
  const copy = [...sessions]
  switch (sort) {
    case 'newest':
      return copy.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    case 'score_high':
      return copy.sort((a, b) => b.score - a.score)
    case 'score_low':
      return copy.sort((a, b) => a.score - b.score)
    case 'rep':
      return copy.sort((a, b) => a.rep.name.localeCompare(b.rep.name))
    default:
      return copy
  }
}

export function buildSessionsCsvRows(sessions: Session[]): string[][] {
  const header = ['Rep', 'Module', 'Score', 'Delta', 'Duration (min)', 'Status', 'Completed']
  const rows = sessions.map((s) => [
    s.rep.name,
    s.moduleTitle,
    String(s.score),
    String(s.scoreDelta),
    String(s.durationMins),
    s.status,
    s.completedAt,
  ])
  return [header, ...rows]
}
