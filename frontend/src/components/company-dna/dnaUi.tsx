'use client'

import type { ComponentType, ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AudioLines, GraduationCap, Phone, Plug, RefreshCw, Webhook } from 'lucide-react'
import { PiMicrosoftOutlookLogoFill, PiMicrosoftTeamsLogoFill } from 'react-icons/pi'
import { FaMicrosoft } from 'react-icons/fa'
import { SiAircall, SiGmail, SiGooglecalendar, SiGooglemeet, SiZoom, SiGooglechat, SiGoogledrive, SiHubspot, SiNotion, SiSalesforce, SiSlack } from 'react-icons/si'
import { AMBER_TEXT, BLUE_TEXT, EDGE, FOCUS_RING, QUIET_BTN, RED_TEXT } from '@/components/overview/huddleUi'
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis'
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell'
import { workspaceProviderMeta } from '@/features/workspace/workspaceProviderMeta'
import { cn } from '@/lib/utils'
import { ago, type DnaTool } from './dnaSections'

export const CARD = cn(REP_CARD_SURFACE, 'h-auto')
export const CARD_HOVER =
  'transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[color:var(--bb)] hover:shadow-[0_8px_24px_-8px_rgba(15,23,42,0.16)] motion-reduce:hover:translate-y-0 dark:hover:border-[color:var(--bb)]'
export const BTN = cn(QUIET_BTN, 'bg-[color:var(--s2)] enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:var(--bt)] enabled:hover:text-[color:var(--blue)] dark:bg-transparent')
export const ICON_BTN = cn(
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40 dark:hover:bg-[color:var(--s4)]',
  FOCUS_RING,
)
export const MENU = 'min-w-[13rem] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 shadow-lg'
export const MENU_ITEM = 'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]'
export const MUTED = 'text-[color:var(--t3)]'
export const T2 = 'text-[color:var(--t2)]'
export const FILL = 'bg-[color:var(--s3)] dark:bg-[color:var(--s4)]'

export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'neutral'
const TONE: Record<Tone, { pill: string; text: string; dot: string }> = {
  green: { pill: 'bg-[color:var(--gt)] text-[color:color-mix(in_oklab,var(--g)_62%,var(--t1))]', text: 'text-[color:color-mix(in_oklab,var(--g)_62%,var(--t1))]', dot: 'bg-[color:var(--g)]' },
  blue: { pill: OVERVIEW_PILL.blue, text: BLUE_TEXT, dot: 'bg-[color:var(--blue)]' },
  amber: { pill: OVERVIEW_PILL.amber, text: AMBER_TEXT, dot: 'bg-[color:var(--a)]' },
  red: { pill: OVERVIEW_PILL.red, text: RED_TEXT, dot: 'bg-[color:var(--r)]' },
  neutral: { pill: cn(FILL, T2), text: MUTED, dot: 'bg-[color:var(--t3)] opacity-60' },
}
export const toneClass = (t: Tone) => TONE[t]

export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium tabular-nums', TONE[tone].pill, className)}>{children}</span>
}

export function Status({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]', TONE[tone].text)}>
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', TONE[tone].dot)} />
      {children}
    </span>
  )
}

export function ToolStatus({ tool }: { tool: DnaTool }) {
  const when = ago(tool.lastSyncAt)
  const title = tool.lastSyncAt ? new Date(tool.lastSyncAt).toLocaleString() : undefined
  if (tool.syncing) return <Status tone="blue">Syncing…</Status>
  if (tool.error) return <Status tone="red" title={tool.error}>Sync failed</Status>
  if (when) return <Status tone="green" title={title}>Synced {when}</Status>
  return <Status tone={tool.canSync ? 'neutral' : 'green'}>{tool.canSync ? 'Not synced yet' : 'Connected'}</Status>
}

export function SyncButton({ busy, onClick, label, disabled }: { busy: boolean; onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" className={BTN} onClick={onClick} disabled={busy || disabled} aria-label={busy ? `Syncing ${label}` : `Sync ${label} now`}>
      <RefreshCw className={cn('size-3.5', busy && 'animate-spin motion-reduce:animate-none')} aria-hidden />
      {busy ? 'Syncing…' : 'Sync now'}
    </button>
  )
}

export function IconTile({ icon: Icon, className }: { icon: ComponentType<{ className?: string }>; className?: string }) {
  return (
    <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px]', OVERVIEW_PILL.blue, className)}>
      <Icon className="size-[18px]" />
    </span>
  )
}

// Brand marks keep their own colours; no theme token exists for them.
const BRAND: Record<string, [ComponentType<{ className?: string }>, string]> = {
  hubspot: [SiHubspot, 'text-[#ff7a59]'],
  salesforce: [SiSalesforce, 'text-[#00a1e0]'],
  google_drive: [SiGoogledrive, 'text-[#1fa463]'],
  google_gmail: [SiGmail, 'text-[#ea4335]'],
  google_calendar: [SiGooglecalendar, 'text-[#4285f4]'],
  google_chat: [SiGooglechat, 'text-[#00ac47]'],
  slack: [SiSlack, 'text-[#e01e5a]'],
  notion: [SiNotion, 'text-[color:var(--t1)]'],
  zoom: [SiZoom, 'text-[#0b5cff] dark:text-[#6c9bff]'],
  google_meet: [SiGooglemeet, 'text-[#00897b] dark:text-[#4db6ac]'],
  aircall: [SiAircall, 'text-[#00b388]'],
  dynamics: [FaMicrosoft, 'text-[#002050] dark:text-[#8aa8ff]'],
  gong: [AudioLines, 'text-[#8039df] dark:text-[#b58cff]'],
  chorus: [AudioLines, 'text-[#e4572e] dark:text-[#ff8a66]'],
  dialpad: [Phone, 'text-[#7c52ff] dark:text-[#a98dff]'],
  workday_learning: [GraduationCap, 'text-[#0875e1] dark:text-[#6cb0f5]'],
  webhook_custom: [Webhook, 'text-[color:var(--t2)]'],
  outlook: [PiMicrosoftOutlookLogoFill, 'text-[#0f6cbd] dark:text-[#4aa3ff]'],
  microsoft_teams: [PiMicrosoftTeamsLogoFill, 'text-[#6264a7] dark:text-[#9ea2ff]'],
}

const ALIAS: Record<string, string> = { outlook_calendar: 'outlook', ms_teams: 'microsoft_teams' }

export const toolName = (id: string) => workspaceProviderMeta(id).label

export function ToolLogo({ id, small }: { id: string; small?: boolean }) {
  const [Icon, color] = BRAND[ALIAS[id] ?? id] ?? [Plug, 'text-[color:var(--t2)]']
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-[10px] border bg-[color:var(--s1)]', EDGE, small ? 'size-8' : 'size-10')}>
      {id === 'followupboss'
        ? <span className="text-[11px] font-bold tracking-tight text-[#c4321f] dark:text-[#ff7a66]">FUB</span>
        : <Icon className={cn(small ? 'size-4' : 'size-5', color)} />}
    </span>
  )
}

export function Enter({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay: Math.min(index, 8) * 0.04 }}
    >
      {children}
    </motion.div>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('sn-skeleton-shimmer rounded-md', className)} />
