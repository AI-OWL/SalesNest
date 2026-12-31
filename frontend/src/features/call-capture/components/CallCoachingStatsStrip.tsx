'use client'

import { ClipboardList, Loader2, Sparkles } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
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
        priorDisplay={readyCount > 0 ? 'Calls waiting for you' : 'Nothing pending'}
        headerIcon={ClipboardList}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
        explain={{
          meaning: 'Finished calls with a summary ready for you to check.',
          calculation: 'Open a summary, review it, then release it to your manager. Released calls leave this count.',
        }}
      />
      <WorkspaceKpiStatisticCard
        title="In progress"
        valueDisplay={String(activeCount)}
        priorDisplay={activeCount > 0 ? 'Updates automatically' : 'No active calls'}
        headerIcon={Loader2}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
        explain={{
          meaning: 'Calls that are live right now or still being turned into a summary.',
          calculation: 'Each one moves to Ready to review once processing finishes, usually within a few minutes.',
        }}
      />
      <WorkspaceKpiStatisticCard
        title="Avg. coaching score"
        valueDisplay={avgScore != null ? `${avgScore}` : '0'}
        priorDisplay={avgScore != null ? 'Out of 100' : 'Appears after processing'}
        headerIcon={Sparkles}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
        explain={{
          meaning: 'The average AI coaching score of your calls waiting for review, out of 100.',
          calculation: 'Each processed call gets an AI coaching score. This number is the average of those scores.',
        }}
      />
    </section>
  )
}
