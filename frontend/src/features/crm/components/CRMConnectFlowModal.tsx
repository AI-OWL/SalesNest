'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  MessageSquareQuote,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CRMProvider, CRMSyncProgress } from '@/types'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import {
  getConnectionPreview,
  type CRMPreviewResponse,
} from '@/features/crm/api'
import { resolveSyncTimelineDays } from '@/lib/crm/syncTimelineDays'

const PROVIDER_LABEL: Record<string, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  followupboss: 'Follow Up Boss',
}

interface CRMConnectFlowModalProps {
  isOpen: boolean
  provider: CRMProvider | null
  onClose: () => void
  /** When true, starts deal + objection sync on open */
  autoStart?: boolean
}

function syncPercent(progress: CRMSyncProgress | null): number {
  if (!progress) return 0
  if (progress.type === 'complete') return 100
  const total = progress.deals_total
  const fetched = progress.deals_fetched ?? 0
  if (total && total > 0) return Math.min(99, Math.round((fetched / total) * 100))
  if (progress.type === 'progress' && progress.message?.includes('Analyzing')) return 75
  if (fetched > 0) return Math.min(60, 20 + fetched)
  return 10
}

function formatAmount(amount?: number | null): string | null {
  if (amount == null || Number.isNaN(amount)) return null
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function CRMConnectFlowModal({
  isOpen,
  provider,
  onClose,
  autoStart = true,
}: CRMConnectFlowModalProps) {
  const { getToken } = useAuthStore()
  const { syncing, syncProgress, startSync, fetchConnections, connections } = useCRMStore()

  const [preview, setPreview] = useState<CRMPreviewResponse | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const startedRef = useRef(false)

  const label = provider ? PROVIDER_LABEL[provider] ?? provider : 'CRM'
  const isSyncing = provider ? syncing === provider : false
  const syncDone = syncProgress?.type === 'complete'
  const syncFailed = syncProgress?.type === 'error'
  const supportsDeals = provider === 'hubspot' || provider === 'salesforce'

  const loadPreview = useCallback(async () => {
    if (!provider) return
    const token = await getToken()
    if (!token) return
    setPreviewLoading(true)
    setPreviewError(null)
    try {
      const data = await getConnectionPreview(provider, { token })
      setPreview(data)
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : 'Could not load CRM preview')
    } finally {
      setPreviewLoading(false)
    }
  }, [provider, getToken])

  useEffect(() => {
    if (!isOpen || !provider) {
      startedRef.current = false
      setPreview(null)
      setPreviewError(null)
      return
    }

    void loadPreview()

    if (!autoStart || startedRef.current || !supportsDeals) return
    startedRef.current = true

    void (async () => {
      const token = await getToken()
      if (!token) return
      const conn = connections.find((c) => c.provider === provider)
      startSync(provider, token, resolveSyncTimelineDays(conn))
    })()
  }, [isOpen, provider, autoStart, loadPreview, getToken, startSync, supportsDeals, connections])

  useEffect(() => {
    if (!syncDone || !provider) return
    void (async () => {
      const token = await getToken()
      if (token) await fetchConnections(token)
    })()
  }, [syncDone, provider, getToken, fetchConnections])

  const percent = useMemo(() => syncPercent(syncProgress), [syncProgress])

  if (!isOpen || !provider) return null

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal
      aria-labelledby="crm-connect-flow-title"
    >
      <div className="flex max-h-[min(90vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">
              CRM connected
            </p>
            <h2 id="crm-connect-flow-title" className="mt-1 text-lg font-bold tracking-tight text-[color:var(--t1)]">
              Pulling pipeline data from {label}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
              Deals, closed-lost reasons, and buyer language feed Company Information — not individual contacts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!supportsDeals ? (
            <section className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
              <p className="text-sm text-[color:var(--t1)]">
                Deal and objection sync requires HubSpot or Salesforce. Follow Up Boss does not expose
                pipeline deals in this integration.
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--t1)]">
                  {syncDone ? (
                    <CheckCircle2 className="size-4 text-[color:var(--blue)]" aria-hidden />
                  ) : syncFailed ? (
                    <AlertCircle className="size-4 text-destructive" aria-hidden />
                  ) : (
                    <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" aria-hidden />
                  )}
                  Deals & objections
                </div>
                <span className="text-xs tabular-nums text-[color:var(--t2)]">
                  {syncDone
                    ? `${syncProgress?.deals_fetched ?? 0} deals · ${syncProgress?.objections_found ?? 0} objections`
                    : isSyncing
                      ? syncProgress?.deals_fetched
                        ? `${syncProgress.deals_fetched} deals`
                        : 'Starting…'
                      : preview?.deals_total_estimate
                        ? `${preview.deals_total_estimate} deals in window`
                        : '0'}
                </span>
              </div>

              {!syncFailed && !syncDone ? (
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-300"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              ) : null}

              {syncProgress?.message && !syncDone ? (
                <p className="mb-2 text-xs text-[color:var(--t2)]">{syncProgress.message}</p>
              ) : null}

              {previewLoading ? (
                <p className="text-xs text-[color:var(--t2)]">Loading pipeline preview…</p>
              ) : preview?.deals_sample?.length ? (
                <ul className="space-y-1.5">
                  {preview.deals_sample.map((deal, i) => {
                    const amt = formatAmount(deal.amount)
                    return (
                      <li
                        key={`${deal.name}-${i}`}
                        className="flex items-start gap-2 rounded-lg bg-[color:var(--s3)] px-2.5 py-1.5 text-xs"
                      >
                        <Briefcase className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                        <span>
                          <span className="font-medium text-[color:var(--t1)]">{deal.name}</span>
                          <span className="flex flex-wrap gap-x-2 text-[color:var(--t2)]">
                            {deal.stage ? <span>{deal.stage}</span> : null}
                            {deal.outcome ? <span className="capitalize">{deal.outcome}</span> : null}
                            {amt ? <span>{amt}</span> : null}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : null}

              {preview?.objection_previews?.length ? (
                <div className="mt-3">
                  <p className="mb-1.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                    Sample objections
                  </p>
                  <ul className="space-y-1.5">
                    {preview.objection_previews.map((reason) => (
                      <li
                        key={reason}
                        className="flex gap-2 rounded-lg bg-[color:var(--s3)] px-2.5 py-1.5 text-xs text-[color:var(--t1)]"
                      >
                        <MessageSquareQuote
                          className="mt-0.5 size-3.5 shrink-0 text-[color:var(--blue)]"
                          aria-hidden
                        />
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {preview && !previewLoading ? (
                <p className="mt-2 text-sn-xs text-[color:var(--t2)]">
                  {preview.lost_deals_count} lost · {preview.won_deals_count} won ·{' '}
                  {preview.open_deals_count} open (last 90 days)
                </p>
              ) : null}

              {syncFailed ? (
                <p className="mt-2 text-xs text-destructive">
                  {syncProgress?.message ?? 'Deal sync failed. Retry from Company Information or Integrations.'}
                </p>
              ) : null}
            </section>
          )}

          {previewError ? (
            <p className="text-xs text-[color:var(--t2)]">{previewError}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 border-t border-[color:var(--line2)] px-5 py-4 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="flex-1 border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)]"
            onClick={onClose}
          >
            {syncDone || syncFailed || !supportsDeals ? 'Done' : 'Continue in background'}
          </Button>
          <Button type="button" className="flex-1" asChild>
            <Link href="/companydna">View Company Information</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
