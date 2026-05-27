'use client'

import { AlertTriangle, Briefcase, Link2, Plug } from 'lucide-react'
import type { IntegrationsMetrics } from '@/lib/types/integrations'
import { WorkspaceKpiStatisticCard, type WorkspaceKpiStatisticTone } from '@/components/ui/statistics-card-1'

type IntegrationsStatsStripProps = {
  availableCount: number
  metrics: IntegrationsMetrics
  loading?: boolean
}

/** Four KPI tiles — each icon shell uses a distinct accent (matches library strip variety). */
const KPI_ICON_SHELLS = [
  'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]',
  'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25',
  'bg-orange-500/10 text-orange-300 ring-orange-400/30',
] as const

export function IntegrationsStatsStrip({ availableCount, metrics, loading = false }: IntegrationsStatsStripProps) {
  const dealsTone: WorkspaceKpiStatisticTone =
    metrics.leadsStatus === 'warning' ? 'down' : metrics.leadsStatus === 'good' && metrics.leadsMapped > 0 ? 'up' : 'neutral'

  const dealsDelta =
    metrics.leadsStatus === 'warning'
      ? 'Sync deals'
      : metrics.leadsMapped > 0
        ? 'In DNA'
        : '—'

  const setupTone: WorkspaceKpiStatisticTone = metrics.pendingSetup > 0 ? 'down' : 'neutral'
  const setupDelta = metrics.pendingSetup > 0 ? `${metrics.pendingSetup} open` : '—'

  const items = [
    {
      title: 'Available',
      valueDisplay: loading ? '—' : availableCount.toLocaleString(),
      priorDisplay: 'CRM connectors',
      deltaDisplay: '—',
      tone: 'neutral' as const,
      icon: Plug,
      iconClass: KPI_ICON_SHELLS[0],
    },
    {
      title: 'Connected',
      valueDisplay: loading ? '—' : metrics.connected.toLocaleString(),
      priorDisplay: loading ? '—' : metrics.connectedName,
      deltaDisplay: metrics.connected > 0 ? 'Active' : '—',
      tone: (metrics.connected > 0 ? 'up' : 'neutral') as WorkspaceKpiStatisticTone,
      icon: Link2,
      iconClass: KPI_ICON_SHELLS[1],
    },
    {
      title: 'Deals synced',
      valueDisplay: loading ? '—' : metrics.leadsMapped.toLocaleString(),
      priorDisplay: loading ? '—' : 'Pipeline + objections in DNA',
      deltaDisplay: loading ? '—' : dealsDelta,
      tone: loading ? ('neutral' as const) : dealsTone,
      icon: Briefcase,
      iconClass: KPI_ICON_SHELLS[2],
    },
    {
      title: 'Needs setup',
      valueDisplay: loading ? '—' : metrics.pendingSetup.toLocaleString(),
      priorDisplay: loading ? '—' : metrics.pendingNames === '—' ? 'All connected' : metrics.pendingNames,
      deltaDisplay: loading ? '—' : setupDelta,
      tone: loading ? ('neutral' as const) : setupTone,
      icon: AlertTriangle,
      iconClass: KPI_ICON_SHELLS[3],
    },
  ] as const

  return (
    <section
      aria-label="Integrations KPIs"
      className="grid grid-cols-1 gap-3 px-7 py-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
    >
      {items.map((item, index) => (
        <WorkspaceKpiStatisticCard
          key={item.title}
          title={item.title}
          valueDisplay={item.valueDisplay}
          deltaDisplay={item.deltaDisplay}
          tone={item.tone}
          comparisonLead="scope"
          priorDisplay={item.priorDisplay}
          motionDelayMs={index * 55}
          headerIcon={item.icon}
          headerIconShellClassName={item.iconClass}
        />
      ))}
    </section>
  )
}
