'use client'

import Link from 'next/link'
import {
  ArrowRight,
  Briefcase,
  Database,
  Loader2,
  MessageSquareQuote,
  RefreshCw,
  X,
} from 'lucide-react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CRMConnection, CRMProvider } from '@/types'
import { getCrmDnaMappingProfile } from '@/features/crm/crmDnaMappingCatalog'
import { CrmModalShell } from '@/features/crm/components/CrmModalShell'

const PROVIDER_LABEL: Record<CRMProvider, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  followupboss: 'Follow Up Boss',
}

type CRMDnaMappingModalProps = {
  isOpen: boolean
  provider: CRMProvider | null
  connection?: CRMConnection
  onClose: () => void
  onSyncNow?: () => void
  isSyncing?: boolean
}

function formatTimeAgo(dateString?: string | null) {
  if (!dateString) return 'Never'
  const diff = Date.now() - new Date(dateString).getTime()
  const mins = Math.floor(diff / 60000)
  const hrs = Math.floor(diff / 3600000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function CRMDnaMappingModal({
  isOpen,
  provider,
  connection,
  onClose,
  onSyncNow,
  isSyncing = false,
}: CRMDnaMappingModalProps) {
  if (!provider) return null

  const profile = getCrmDnaMappingProfile(provider)
  const label = PROVIDER_LABEL[provider]
  const dealsCount = connection?.last_sync_deals_count ?? 0
  const objectionsCount = connection?.last_sync_objections_count ?? 0
  const supportsDeals = provider === 'hubspot' || provider === 'salesforce'

  return (
    <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="max-w-xl" zIndex="nested">
      <div className="flex max-h-[min(85vh,680px)] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5">
          <div className="min-w-0">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              CRM data mapping
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-[color:var(--t1)]">{profile.title}</h2>
            <p className={cn('mt-2 text-sn-sm leading-relaxed', DNA_CARD_MUTED)}>{profile.summary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        {connection ? (
          <div className="grid grid-cols-3 gap-2 border-b border-[color:var(--line2)] px-6 py-4">
            <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
              <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Last sync</p>
              <p className="mt-0.5 text-sn-sm font-semibold text-[color:var(--t1)]">
                {formatTimeAgo(connection.last_sync_at)}
              </p>
            </div>
            {supportsDeals ? (
              <>
                <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Deals</p>
                  <p className="mt-0.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{dealsCount}</p>
                </div>
                <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>
                    Objections
                  </p>
                  <p className="mt-0.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                    {objectionsCount}
                  </p>
                </div>
              </>
            ) : (
              <div className="col-span-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Sync focus</p>
                <p className="mt-0.5 text-sn-sm font-semibold text-[color:var(--t1)]">Contacts & activity</p>
              </div>
            )}
          </div>
        ) : null}

        <div className="sn-scrollbar-none flex-1 overflow-y-auto px-6 py-5">
          <h3 className="mb-3 flex items-center gap-2 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t2)]">
            <Database className="size-3.5 text-[color:var(--blue)]" aria-hidden />
            What maps into Company Information
          </h3>
          <ul className="space-y-2.5">
            {profile.rows.map((row) => (
              <li
                key={row.id}
                className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-3.5 transition-colors hover:border-[color:var(--line)]"
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]">
                    {row.id === 'objections' ? (
                      <MessageSquareQuote className="size-4 text-[color:var(--blue)]" aria-hidden />
                    ) : (
                      <Briefcase className="size-4 text-[color:var(--blue)]" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sn-xs font-medium text-[color:var(--t2)]">{row.crmSource}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--t1)]">
                      <ArrowRight className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                      {row.companyDnaTarget}
                    </p>
                    <p className={cn('mt-1 text-sn-xs leading-snug', DNA_CARD_MUTED)}>{row.detail}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] px-6 py-4">
          <Button type="button" variant="outline" size="sm" className="rounded-lg shadow-none" onClick={onClose}>
            Close
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              asChild
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg shadow-none"
            >
              <Link href="/companydna">View Company Information</Link>
            </Button>
            {onSyncNow ? (
              <Button
                type="button"
                size="sm"
                disabled={isSyncing}
                className="gap-1.5 rounded-lg border-0 bg-[color:var(--blue)] text-white shadow-none hover:opacity-95"
                onClick={onSyncNow}
              >
                {isSyncing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
                Sync {label}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </CrmModalShell>
  )
}
