'use client'

import { AlertTriangle, Briefcase, Link2, Plug } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import type { IntegrationsMetrics } from '@/lib/types/integrations'
import { isUiEmDash } from '@/lib/ui/uiEmptyDash'

type IntegrationsStatsStripProps = {
  availableCount: number
  metrics: IntegrationsMetrics
  /** Workspace apps already linked (Drive, Slack, …). */
  workspaceConnectedCount?: number
  loading?: boolean
}

/**
 * Same chrome as Overview key metrics: eyebrow, 4-up grid, WorkspaceKpiStatisticCard.
 */
export function IntegrationsStatsStrip({
  availableCount,
  metrics,
  workspaceConnectedCount = 0,
  loading = false,
}: IntegrationsStatsStripProps) {
  const connectedTotal = metrics.connected + workspaceConnectedCount

  const connectedCaption =
    loading
      ? 'Loading'
      : connectedTotal > 0
        ? workspaceConnectedCount > 0 && metrics.connected > 0
          ? `${metrics.connected} CRM · ${workspaceConnectedCount} apps`
          : metrics.connected > 0
            ? metrics.connectedName || 'CRM linked'
            : `${workspaceConnectedCount} app${workspaceConnectedCount === 1 ? '' : 's'} linked`
        : 'None linked yet'

  const dealsCaption =
    loading
      ? 'Loading'
      : metrics.leadsStatus === 'warning'
        ? 'Run a sync'
        : metrics.leadsMapped > 0
          ? 'In Company Information'
          : 'No deals yet'

  const setupCaption =
    loading
      ? 'Loading'
      : metrics.pendingSetup <= 0 || isUiEmDash(metrics.pendingNames)
        ? 'All set'
        : metrics.pendingNames

  return (
    <section aria-label="Key metrics" className="shrink-0 px-7 py-5">
      <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        Key metrics
      </p>
      <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        <WorkspaceKpiStatisticCard
          loading={loading}
          title="Available"
          valueDisplay={availableCount.toLocaleString()}
          priorDisplay="Connectors you can enable"
          headerIcon={Plug}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
          motionDelayMs={0}
        />
        <WorkspaceKpiStatisticCard
          loading={loading}
          title="Connected"
          valueDisplay={connectedTotal.toLocaleString()}
          priorDisplay={connectedCaption}
          headerIcon={Link2}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.blue}
          motionDelayMs={40}
        />
        <WorkspaceKpiStatisticCard
          loading={loading}
          title="Deals synced"
          valueDisplay={metrics.leadsMapped.toLocaleString()}
          priorDisplay={dealsCaption}
          headerIcon={Briefcase}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
          motionDelayMs={80}
        />
        <WorkspaceKpiStatisticCard
          loading={loading}
          title="Needs setup"
          valueDisplay={metrics.pendingSetup.toLocaleString()}
          priorDisplay={setupCaption}
          headerIcon={AlertTriangle}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
          motionDelayMs={120}
        />
      </div>
    </section>
  )
}
