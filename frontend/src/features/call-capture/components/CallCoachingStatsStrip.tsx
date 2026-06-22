'use client'

import { ClipboardList, Loader2, Sparkles } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { callCoachingScore } from '@/features/call-capture/sessionUtils'

type CallCoachingStatsStripProps = {
  readyCount: number
  activeCount: number
  sessions: UnifiedSession[]
}

function averageScore(sessions: UnifiedSession[]): number | null {
  const scores = sessions
    .map((s) => callCoachingScore(s))
    .filter((n): n is number => n != null)
  if (scores.length === 0) return null
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
}

export function CallCoachingStatsStrip({ readyCount, activeCount, sessions }: CallCoachingStatsStripProps) {
  const avgScore = averageScore(sessions.filter((s) => s.state === 'PENDING_REP_REVIEW'))

  return (
    <section
      aria-label="Call coaching overview"
      className="grid grid-cols-2 gap-3 xl:grid-cols-3"
    >
      <WorkspaceKpiStatisticCard
        title="Ready to review"
        valueDisplay={String(readyCount)}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="finished calls waiting for you"
        priorDisplay={readyCount > 0 ? 'Open a summary to release to your manager' : 'Nothing pending right now'}
        headerIcon={ClipboardList}
        headerIconShellClassName="bg-emerald-500/10 text-emerald-400 ring-emerald-500/25"
      />
      <WorkspaceKpiStatisticCard
        title="In progress"
        valueDisplay={String(activeCount)}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="live or processing into a summary"
        priorDisplay={activeCount > 0 ? 'Refreshes automatically' : 'No active captures'}
        headerIcon={Loader2}
        headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25"
      />
      <WorkspaceKpiStatisticCard
        title="Avg. coaching score"
        valueDisplay={avgScore != null ? `${avgScore}` : '—'}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="across calls ready to review"
        priorDisplay={avgScore != null ? 'Out of 100 · AI-generated' : 'Scores appear after processing'}
        headerIcon={Sparkles}
        headerIconShellClassName="bg-violet-500/10 text-violet-300 ring-violet-500/25"
      />
    </section>
  )
}
