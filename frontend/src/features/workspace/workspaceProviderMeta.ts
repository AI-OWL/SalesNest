import { Cloud, HardDrive, Mail, MessageSquare } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { WorkspaceConnection, WorkspaceProviderId } from '@/features/workspace/api'

export type WorkspaceLiveStatus = 'live' | 'syncing' | 'disconnected'

export type WorkspaceProviderMeta = {
  label: string
  icon: LucideIcon
  iconWrap: string
  iconColor: string
  accentLine: string
  defaultDescription: string
}

export const WORKSPACE_PROVIDER_META: Record<WorkspaceProviderId, WorkspaceProviderMeta> = {
  google_drive: {
    label: 'Google Drive',
    icon: HardDrive,
    iconWrap: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]',
    iconColor: 'text-[color:var(--blue)]',
    accentLine: 'from-transparent via-[color:var(--blue)] to-transparent',
    defaultDescription: 'Sync decks, playbooks, and enablement files into Company DNA.',
  },
  google_gmail: {
    label: 'Gmail',
    icon: Mail,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_12%,var(--s3))]',
    iconColor: 'text-amber-400',
    accentLine: 'from-transparent via-amber-400 to-transparent',
    defaultDescription: 'Pull thread context and customer language into coaching signals.',
  },
  slack: {
    label: 'Slack',
    icon: MessageSquare,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_12%,var(--s3))]',
    iconColor: 'text-emerald-400',
    accentLine: 'from-transparent via-emerald-400 to-transparent',
    defaultDescription: 'Watch channels for deal updates and team knowledge.',
  },
  notion: {
    label: 'Notion',
    icon: Cloud,
    iconWrap: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]',
    iconColor: 'text-[color:var(--blue)]',
    accentLine: 'from-transparent via-[color:var(--blue)] to-transparent',
    defaultDescription: 'Sync wiki pages and playbooks from your workspace.',
  },
}

export function workspaceProviderMeta(providerId: string, fallbackName?: string): WorkspaceProviderMeta {
  const known = WORKSPACE_PROVIDER_META[providerId as WorkspaceProviderId]
  if (known) return known
  return {
    label: fallbackName ?? providerId,
    icon: Cloud,
    iconWrap: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]',
    iconColor: 'text-[color:var(--blue)]',
    accentLine: 'from-transparent via-[color:var(--blue)] to-transparent',
    defaultDescription: 'Sync files and activity into your workspace context.',
  }
}

export function resolveWorkspaceLiveStatus(conn: WorkspaceConnection): WorkspaceLiveStatus {
  if (conn.status !== 'connected') return 'disconnected'
  const sync = (conn.last_sync_status ?? '').toLowerCase()
  if (sync === 'running' || sync === 'syncing' || sync === 'in_progress') return 'syncing'
  if (conn.last_sync_error) return 'disconnected'
  return 'live'
}

export function workspaceStatusLabel(status: WorkspaceLiveStatus): string {
  if (status === 'live') return 'Live'
  if (status === 'syncing') return 'Syncing'
  return 'Disconnected'
}

export function formatWorkspaceSyncTime(iso?: string | null): string {
  if (!iso) return 'Never synced'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Never synced'
  const diff = Date.now() - date.getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function sanitizeWorkspaceError(message: string | null | undefined): string | null {
  if (!message) return null
  if (message.includes('workspace_connections') && message.includes('does not exist')) {
    return 'Workspace sync is not configured on this environment yet. Connect from Integrations once your admin enables it.'
  }
  if (message.length > 160) return 'Could not load workspace connections. Try again from Integrations.'
  return message
}
