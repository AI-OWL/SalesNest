import { cache } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
import type { SessionsPageData, Session } from '@/lib/types/sessions'

const REPS = {
  avery: {
    id: 'rep-avery',
    name: 'Avery Chen',
    initials: 'AC',
    avatarColor: '#059669',
  },
  jordan: {
    id: 'rep-jordan',
    name: 'Jordan Mills',
    initials: 'JM',
    avatarColor: '#0d9488',
  },
  sam: {
    id: 'rep-sam',
    name: 'Sam Okonkwo',
    initials: 'SO',
    avatarColor: '#10b981',
  },
  riley: {
    id: 'rep-riley',
    name: 'Riley Park',
    initials: 'RP',
    avatarColor: '#047857',
  },
} as const

function session(partial: Session): Session {
  return partial
}

/**
 * Mock sessions list for the redesigned Sessions page (RSC → client).
 * Replace with a real API when backend exposes rep-scoped coaching rows.
 *
 * `cache()` dedupes within a single request; `noStore()` avoids stale static snapshots.
 */
export const fetchSessionsData = cache(async (): Promise<SessionsPageData> => {
  noStore()
  const sessions: Session[] = [
    session({
      id: 'sess-001',
      rep: REPS.avery,
      moduleTitle: 'Enterprise discovery — budget & authority',
      moduleId: 'mod-discovery-01',
      score: 86,
      scoreDelta: 5,
      trendData: [68, 72, 78, 81, 86],
      durationMins: 14,
      completedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      status: 'completed',
      skills: {
        pitchFlow: 88,
        objections: 82,
        discovery: 90,
        closing: 80,
        competitor: 78,
      },
      aiInsights: [
        { id: 'i1', type: 'strength', text: 'Strong pacing through the qualification ladder — buyer stayed engaged when you reframed cost as outcomes.' },
        { id: 'i2', type: 'improve', text: 'Tighten the transition into pricing: confirm economic buyer one more time before you anchor.' },
        { id: 'i3', type: 'strength', text: 'Objection handling on timeline was crisp; you validated then redirected to success criteria.' },
      ],
      keyMoments: [
        { id: 'm1', type: 'strength', text: 'Reframed “too expensive” into ROI milestones.', timestamp: '8:24' },
        { id: 'm2', type: 'improve', text: 'Missed naming the champion explicitly before next steps.', timestamp: '11:02' },
        { id: 'm3', type: 'strength', text: 'Summarized pain in the buyer’s words before proposing a pilot.', timestamp: '14:40' },
        { id: 'm4', type: 'improve', text: 'Could confirm procurement path earlier.', timestamp: '—' },
      ],
    }),
    session({
      id: 'sess-002',
      rep: REPS.jordan,
      moduleTitle: 'Competitive displacement — rip & replace',
      moduleId: 'mod-comp-02',
      score: 54,
      scoreDelta: -8,
      trendData: [70, 65, 62, 58, 54],
      durationMins: 22,
      completedAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      status: 'needs_review',
      skills: {
        pitchFlow: 52,
        objections: 48,
        discovery: 58,
        closing: 55,
        competitor: 62,
      },
      aiInsights: [
        { id: 'i1', type: 'improve', text: 'Early pitch leaned on features; lead with a sharp “why switch now” story tied to their KPIs.' },
        { id: 'i2', type: 'strength', text: 'Discovery on current stack pain was honest — good trust-building before the wedge.' },
      ],
      keyMoments: [
        { id: 'm1', type: 'improve', text: 'Long monologue after competitor name-drop — buyer disengaged briefly.', timestamp: '6:11' },
        { id: 'm2', type: 'strength', text: 'Strong clarifying question on renewal constraints.', timestamp: '9:55' },
        { id: 'm3', type: 'improve', text: 'Closing ask was soft; no mutual action plan.', timestamp: '18:30' },
      ],
    }),
    session({
      id: 'sess-003',
      rep: REPS.sam,
      moduleTitle: 'Executive briefing — 10-minute narrative',
      moduleId: 'mod-exec-03',
      score: 91,
      scoreDelta: 3,
      trendData: [82, 84, 86, 88, 91],
      durationMins: 11,
      completedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'completed',
      skills: {
        pitchFlow: 92,
        objections: 88,
        discovery: 85,
        closing: 94,
        competitor: 90,
      },
      aiInsights: [
        { id: 'i1', type: 'strength', text: 'Executive summary was tight — problem, proof, plan in under two minutes.' },
        { id: 'i2', type: 'strength', text: 'Excellent use of a concrete customer proof point with metrics the CFO would care about.' },
        { id: 'i3', type: 'improve', text: 'Leave 30s for their priorities — you almost ran the full clock without a pause.' },
      ],
      keyMoments: [
        { id: 'm1', type: 'strength', text: 'Opened with a crisp hypothesis on their Q3 bottleneck.', timestamp: '1:12' },
        { id: 'm2', type: 'strength', text: 'Bridged from IT concern to business outcome smoothly.', timestamp: '4:48' },
        { id: 'm3', type: 'improve', text: 'Could have confirmed meeting outcome and owner on the calendar.', timestamp: '9:20' },
        { id: 'm4', type: 'strength', text: 'Confident ask for a working session with finance.', timestamp: '9:44' },
      ],
    }),
    session({
      id: 'sess-004',
      rep: REPS.riley,
      moduleTitle: 'Cold call — first 90 seconds',
      moduleId: 'mod-cold-04',
      score: 0,
      scoreDelta: 0,
      trendData: [0, 0, 0, 0, 0],
      durationMins: 6,
      completedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      status: 'in_progress',
      skills: {
        pitchFlow: 0,
        objections: 0,
        discovery: 0,
        closing: 0,
        competitor: 0,
      },
      aiInsights: [
        { id: 'i1', type: 'improve', text: 'Session still in progress — complete the simulation for a full coaching pass.' },
      ],
      keyMoments: [
        { id: 'm1', type: 'improve', text: 'Opening hook referenced a generic industry line — personalize with their hiring signal.', timestamp: '0:42' },
      ],
    }),
    session({
      id: 'sess-005',
      rep: REPS.avery,
      moduleTitle: 'Negotiation — tradeables & walk-away',
      moduleId: 'mod-neg-05',
      score: 72,
      scoreDelta: -2,
      trendData: [76, 78, 75, 74, 72],
      durationMins: 18,
      completedAt: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'completed',
      skills: {
        pitchFlow: 74,
        objections: 70,
        discovery: 76,
        closing: 68,
        competitor: 72,
      },
      aiInsights: [
        { id: 'i1', type: 'strength', text: 'Clear articulation of trade space — you separated list price from packaged services well.' },
        { id: 'i2', type: 'improve', text: 'When challenged on discount, slow down and label the tactic before responding.' },
      ],
      keyMoments: [
        { id: 'm1', type: 'strength', text: 'Named a concession and paired it with a reciprocal ask.', timestamp: '7:05' },
        { id: 'm2', type: 'improve', text: 'Responded to pressure too quickly — breathe, then restate terms.', timestamp: '12:18' },
        { id: 'm3', type: 'strength', text: 'Re-grounded on mutual success metrics before revisiting price.', timestamp: '15:02' },
      ],
    }),
  ]

  const scored = sessions.filter((s) => s.status === 'completed' && s.score > 0)
  const avgScore =
    scored.length > 0 ? Math.round(scored.reduce((a, s) => a + s.score, 0) / scored.length) : null
  const completedWithDuration = sessions.filter((s) => s.status === 'completed' && s.durationMins > 0)
  const avgDurationMins =
    completedWithDuration.length > 0
      ? Math.round(
          completedWithDuration.reduce((a, s) => a + s.durationMins, 0) / completedWithDuration.length,
        )
      : null

  const repIds = new Set(sessions.map((s) => s.rep.id))

  const startOfWeek = new Date()
  const day = startOfWeek.getDay()
  const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1)
  startOfWeek.setHours(0, 0, 0, 0)
  startOfWeek.setDate(diff)

  const thisWeekSessions = sessions.filter((s) => new Date(s.completedAt) >= startOfWeek)
  const needsCoachingReps = new Set(
    thisWeekSessions.filter((s) => s.score > 0 && s.score < 60).map((s) => s.rep.id),
  )

  return {
    metrics: {
      totalSessions: sessions.length,
      totalThisWeek: thisWeekSessions.length,
      avgScore,
      avgScoreDelta: 2,
      avgDurationMins,
      needsCoaching: needsCoachingReps.size,
      repCount: repIds.size,
    },
    sessions,
  }
})
