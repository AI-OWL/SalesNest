'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  MessageSquareQuote,
  UserRound,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CRMProvider, CRMSyncProgress } from '@/types'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import {
  getCrmEnrichmentStatus,
  getConnectionPreview,
  startCrmEnrichment,
  type CRMPreviewResponse,
  type CrmEnrichmentStatusApi,
} from '@/features/crm/api'

const PROVIDER_LABEL: Record<string, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  followupboss: 'Follow Up Boss',
}

interface CRMConnectFlowModalProps {
  isOpen: boolean
  provider: CRMProvider | null
  onClose: () => void
  /** When true, starts contact sync + objection enrichment on open */
  autoStart?: boolean
}

function syncPercent(progress: CRMSyncProgress | null): number {
  if (!progress) return 0
  if (progress.type === 'complete') return 100
  const total = progress.contacts_total
  const fetched = progress.contacts_fetched ?? 0
  if (total && total > 0) return Math.min(99, Math.round((fetched / total) * 100))
  if (fetched > 0) return Math.min(90, 12 + fetched * 3)
  return 8
}

export function CRMConnectFlowModal({
  isOpen,
  provider,
  onClose,
  autoStart = true,
}: CRMConnectFlowModalProps) {
  const { getToken } = useAuthStore()
  const { syncing, syncProgress, startSync, fetchConnections } = useCRMStore()

  const [preview, setPreview] = useState<CRMPreviewResponse | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [enrichment, setEnrichment] = useState<CrmEnrichmentStatusApi | null>(null)
  const [recentContacts, setRecentContacts] = useState<string[]>([])
  const startedRef = useRef(false)

  const label = provider ? PROVIDER_LABEL[provider] ?? provider : 'CRM'
  const isSyncing = provider ? syncing === provider : false
  const syncDone = syncProgress?.type === 'complete'
  const syncFailed = syncProgress?.type === 'error'
  const supportsObjections = provider === 'hubspot' || provider === 'salesforce'
  const enrichmentDone = enrichment?.status === 'complete'
  const enrichmentRunning = enrichment?.status === 'pending'
  const enrichmentFailed = enrichment?.status === 'failed'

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

  const pollEnrichment = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    try {
      const status = await getCrmEnrichmentStatus({ token })
      setEnrichment(status)
      return status
    } catch {
      return null
    }
  }, [getToken])

  useEffect(() => {
    if (!isOpen || !provider) {
      startedRef.current = false
      setPreview(null)
      setPreviewError(null)
      setEnrichment(null)
      setRecentContacts([])
      return
    }

    void loadPreview()

    if (!autoStart || startedRef.current) return
    startedRef.current = true

    void (async () => {
      const token = await getToken()
      if (!token) return
      startSync(provider, token)
      if (supportsObjections) {
        try {
          await startCrmEnrichment(90, { token })
        } catch {
          /* enrichment optional if CRM not ready yet */
        }
      }
    })()
  }, [isOpen, provider, autoStart, loadPreview, getToken, startSync, supportsObjections])

  useEffect(() => {
    if (!isOpen || !supportsObjections) return
    let cancelled = false
    const tick = async () => {
      const status = await pollEnrichment()
      if (cancelled) return
      if (status?.status === 'pending') {
        window.setTimeout(tick, 2500)
      }
    }
    void tick()
    return () => {
      cancelled = true
    }
  }, [isOpen, supportsObjections, pollEnrichment])

  useEffect(() => {
    if (!syncProgress?.message) return
    if (syncProgress.type === 'progress' || syncProgress.type === 'contact') {
      const msg = syncProgress.message
      if (msg.startsWith('Processed:') || msg.startsWith('Fetched:')) {
        const name = msg.replace(/^(Processed|Fetched):\s*/, '').trim()
        if (name) {
          setRecentContacts((prev) => [name, ...prev.filter((n) => n !== name)].slice(0, 6))
        }
      }
    }
  }, [syncProgress])

  useEffect(() => {
    if (!syncDone || !provider) return
    void (async () => {
      const token = await getToken()
      if (token) await fetchConnections(token)
    })()
  }, [syncDone, provider, getToken, fetchConnections])

  const percent = useMemo(() => syncPercent(syncProgress), [syncProgress])

  if (!isOpen || !provider) return null

  const allComplete =
    syncDone && (!supportsObjections || enrichmentDone || enrichmentFailed)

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
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">
              CRM connected
            </p>
            <h2 id="crm-connect-flow-title" className="mt-1 text-lg font-bold tracking-tight text-[color:var(--t1)]">
              Pulling data from {label}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
              Contacts sync into your workspace. Lost-deal reasons feed Company DNA objections.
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
          {/* Contact sync */}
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
                Customer contacts
              </div>
              <span className="text-xs tabular-nums text-[color:var(--t2)]">
                {syncDone
                  ? `${syncProgress?.contacts_created ?? 0} new · ${syncProgress?.contacts_updated ?? 0} updated`
                  : isSyncing
                    ? `${syncProgress?.contacts_fetched ?? 0} processed`
                    : 'Starting…'}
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
            {recentContacts.length > 0 ? (
              <ul className="space-y-1.5">
                {recentContacts.map((name) => (
                  <li
                    key={name}
                    className="flex items-center gap-2 rounded-lg bg-[color:var(--s3)] px-2.5 py-1.5 text-xs text-[color:var(--t1)]"
                  >
                    <UserRound className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                    {name}
                  </li>
                ))}
              </ul>
            ) : previewLoading ? (
              <p className="text-xs text-[color:var(--t2)]">Loading sample contacts…</p>
            ) : preview?.contacts_sample.length ? (
              <ul className="space-y-1.5">
                {preview.contacts_sample.map((c, i) => (
                  <li
                    key={`${c.email ?? c.name}-${i}`}
                    className="flex items-start gap-2 rounded-lg bg-[color:var(--s3)] px-2.5 py-1.5 text-xs"
                  >
                    <UserRound className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                    <span>
                      <span className="font-medium text-[color:var(--t1)]">{c.name}</span>
                      {c.company ? (
                        <span className="flex items-center gap-1 text-[color:var(--t2)]">
                          <Building2 className="size-3" aria-hidden />
                          {c.company}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {preview && !previewLoading ? (
              <p className="mt-2 text-[11px] text-[color:var(--t2)]">
                ~{preview.contacts_total_estimate} contacts available in {label}
              </p>
            ) : null}
          </section>

          {/* Objections */}
          {supportsObjections ? (
            <section className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--t1)]">
                  {enrichmentDone ? (
                    <CheckCircle2 className="size-4 text-[color:var(--blue)]" aria-hidden />
                  ) : enrichmentFailed ? (
                    <AlertCircle className="size-4 text-destructive" aria-hidden />
                  ) : (
                    <Loader2
                      className={cn('size-4 text-[color:var(--blue)]', enrichmentRunning && 'animate-spin')}
                      aria-hidden
                    />
                  )}
                  Objections & lost deals
                </div>
                <span className="text-xs tabular-nums text-[color:var(--t2)]">
                  {enrichmentDone
                    ? `${enrichment?.objections_found ?? 0} objections`
                    : enrichmentRunning
                      ? `${enrichment?.deals_analyzed ?? 0} deals analyzed`
                      : preview?.lost_deals_count
                        ? `${preview.lost_deals_count} lost deals found`
                        : 'Analyzing…'}
                </span>
              </div>
              {preview?.objection_previews?.length ? (
                <ul className="space-y-1.5">
                  {preview.objection_previews.map((reason) => (
                    <li
                      key={reason}
                      className="flex gap-2 rounded-lg bg-[color:var(--s3)] px-2.5 py-1.5 text-xs text-[color:var(--t1)]"
                    >
                      <MessageSquareQuote className="mt-0.5 size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                      {reason}
                    </li>
                  ))}
                </ul>
              ) : enrichmentRunning ? (
                <p className="text-xs text-[color:var(--t2)]">
                  Extracting buyer language and closed-lost reasons for Company DNA…
                </p>
              ) : enrichmentFailed ? (
                <p className="text-xs text-destructive">
                  {enrichment?.error ?? 'Objection analysis failed. You can retry from Company DNA.'}
                </p>
              ) : (
                <p className="text-xs text-[color:var(--t2)]">No lost-deal reasons found yet in the selected window.</p>
              )}
            </section>
          ) : null}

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
            {allComplete ? 'Done' : 'Continue in background'}
          </Button>
          <Button type="button" className="flex-1" asChild>
            <Link href="/companydna">View Company DNA</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
