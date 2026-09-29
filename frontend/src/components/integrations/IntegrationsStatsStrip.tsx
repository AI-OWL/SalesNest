'use client'

import { AlertTriangle, Briefcase, Link2, Plug } from 'lucide-react'
import { DnaMetricCard } from '@/components/company-dna/DnaMetricCard'
import type { IntegrationsMetrics } from '@/lib/types/integrations'
import { isUiEmDash } from '@/lib/ui/uiEmptyDash'

type IntegrationsStatsStripProps = {
  availableCount: number
  metrics: IntegrationsMetrics
  loading?: boolean
}

export function IntegrationsStatsStrip({ availableCount, metrics, loading = false }: IntegrationsStatsStripProps) {
  const connectedSubtitle = loading
    ? ''
    : metrics.connected > 0
      ? metrics.connectedName
      : 'Connect a CRM to sync pipeline data'

  const dealsSubtitle = loading
    ? ''
    : metrics.leadsStatus === 'warning'
      ? 'Run a sync to pull deals and objections'
      : metrics.leadsMapped > 0
        ? 'Pipeline + objections in Company Information'
        : 'No deals synced yet'

  const setupSubtitle = loading
    ? ''
    : isUiEmDash(metrics.pendingNames)
      ? 'All CRMs connected'
      : metrics.pendingNames

  return (
    <section
      aria-label="Integrations KPIs"
      className="grid grid-cols-1 gap-3 px-7 py-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
    >
      <DnaMetricCard
        title="Available"
        value={loading ? '0' : availableCount.toLocaleString()}
        subtitle="CRM connectors you can enable"
        icon={Plug}
        iconTone="violet"
      />
      <DnaMetricCard
        title="Connected"
        value={loading ? '0' : metrics.connected.toLocaleString()}
        subtitle={connectedSubtitle}
        icon={Link2}
        iconTone="blue"
      />
      <DnaMetricCard
        title="Deals synced"
        value={loading ? '0' : metrics.leadsMapped.toLocaleString()}
        subtitle={dealsSubtitle}
        icon={Briefcase}
        iconTone="emerald"
      />
      <DnaMetricCard
        title="Needs setup"
        value={loading ? '0' : metrics.pendingSetup.toLocaleString()}
        subtitle={setupSubtitle}
        icon={AlertTriangle}
        iconTone="orange"
      />
    </section>
  )
}
