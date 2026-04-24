export type IntegrationStatus = 'connected' | 'connected_warning' | 'disconnected' | 'coming_soon'

export type SyncEventType = 'sync_complete' | 'sync_error' | 'connected' | 'disconnected' | 'overdue'

export interface IntegrationFeature {
  label: string
  /** true when CRM is connected and feature is usable */
  unlocked: boolean
  /** needs field mapping / setup but CRM is connected */
  needsConfig?: boolean
}

export interface Integration {
  id: string
  name: string
  logoInitials: string
  logoColor: string
  logoBg: string
  logoBorder: string
  status: IntegrationStatus
  description: string
  lastSyncAt: string | null
  lastSyncAgo: string
  leadsCount: number | null
  leadsLabel: string
  features: IntegrationFeature[]
  syncWarning?: string
  isStale?: boolean
  /** e.g. disconnected CRM showing CRM-side counts — explain in UI */
  statsExplainer?: string
  isApiKeyProvider?: boolean
}

export interface SyncEvent {
  id: string
  type: SyncEventType
  title: string
  description: string
  occurredAt: string
  severity: 'success' | 'warning' | 'info' | 'error'
  pill?: string
}

export type LeadsMetricStatus = 'good' | 'warning' | 'empty'

export interface IntegrationsMetrics {
  connected: number
  connectedName: string
  leadsMapped: number
  leadsStatus: LeadsMetricStatus
  pendingSetup: number
  pendingNames: string
  syncedToday: number
}

export interface ComingSoonItem {
  id: string
  name: string
  initials: string
  color: string
  bg: string
  desc: string
}

export interface IntegrationsPageData {
  metrics: IntegrationsMetrics
  integrations: Integration[]
  comingSoon: ComingSoonItem[]
  activityLog: SyncEvent[]
}
