'use client'

import { useMemo, useState } from 'react'
import { X, Settings as SettingsIcon, Zap, AlertTriangle, Loader2, CalendarRange } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CRMProvider, CRMConnection } from '@/types'
import {
  CRM_SYNC_TIMELINE_MAX_DAYS,
  CRM_SYNC_TIMELINE_MIN_DAYS,
  CRM_SYNC_TIMELINE_PRESETS,
  clampSyncTimelineDays,
  formatSyncTimelineLabel,
  resolveSyncTimelineDays,
} from '@/lib/crm/syncTimelineDays'
import { CrmModalShell } from './CrmModalShell'

interface ManageCRMModalProps {
  isOpen: boolean
  onClose: () => void
  connection: CRMConnection
  provider: CRMProvider
  onDisconnect: () => Promise<void>
  onUpdateSettings: (settings: CRMSettings) => Promise<void>
}

export interface CRMSettings {
  autoSync: boolean
  syncFrequency: string
  syncTimelineDays: number
}

const statCardClass =
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4'

export function ManageCRMModal({
  isOpen,
  onClose,
  connection,
  provider,
  onDisconnect,
  onUpdateSettings,
}: ManageCRMModalProps) {
  const supportsDealHistory = provider === 'hubspot' || provider === 'salesforce'

  const [activeTab, setActiveTab] = useState<'settings' | 'advanced'>('settings')
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [autoSync, setAutoSync] = useState(Boolean(connection.auto_sync_enabled))
  const [syncFrequency, setSyncFrequency] = useState(connection.sync_frequency ?? 'Every 1 hour')
  const [syncTimelineDays, setSyncTimelineDays] = useState(() => resolveSyncTimelineDays(connection))
  const [customDaysInput, setCustomDaysInput] = useState(() => String(resolveSyncTimelineDays(connection)))

  const isPreset = useMemo(
    () => (CRM_SYNC_TIMELINE_PRESETS as readonly number[]).includes(syncTimelineDays),
    [syncTimelineDays],
  )

  const handleSaveSettings = async () => {
    setIsSaving(true)
    try {
      await onUpdateSettings({
        autoSync: Boolean(autoSync),
        syncFrequency: syncFrequency ?? 'Every 1 hour',
        syncTimelineDays: clampSyncTimelineDays(syncTimelineDays),
      })
      onClose()
    } catch (error) {
      console.error('Failed to save settings:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setIsDeleting(true)
    try {
      await onDisconnect()
      setShowDisconnectConfirm(false)
      onClose()
    } catch (error) {
      console.error('Failed to disconnect:', error)
    } finally {
      setIsDeleting(false)
    }
  }

  const applyCustomDays = () => {
    const parsed = Number.parseInt(customDaysInput, 10)
    const next = clampSyncTimelineDays(parsed)
    setSyncTimelineDays(next)
    setCustomDaysInput(String(next))
  }

  const formatTimeAgo = (dateString?: string) => {
    if (!dateString) return 'Never'
    const diffInHours = Math.abs(Date.now() - new Date(dateString).getTime()) / 36e5
    if (diffInHours < 1) return 'Just now'
    if (diffInHours < 24) return `${Math.floor(diffInHours)}h ago`
    return `${Math.floor(diffInHours / 24)}d ago`
  }

  const apiHealthy = connection.status === 'connected'

  return (
    <>
      <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="max-w-2xl">
        <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-6 py-5">
          <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[color:var(--t1)]">
            {provider} settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 p-6 sm:grid-cols-4">
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Status</p>
            <p className="text-lg font-bold text-[color:var(--blue)]">Connected</p>
          </div>
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Deals</p>
            <p className="text-lg font-bold text-[color:var(--t1)]">{connection.last_sync_deals_count || 0}</p>
          </div>
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Last sync</p>
            <p className="text-lg font-bold text-[color:var(--t1)]">{formatTimeAgo(connection.last_sync_at)}</p>
          </div>
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">
              {supportsDealHistory ? 'History window' : 'Frequency'}
            </p>
            <p className="text-lg font-bold text-[color:var(--t1)]">
              {supportsDealHistory
                ? formatSyncTimelineLabel(syncTimelineDays)
                : (syncFrequency ?? 'Every 1 hour').replace('Every ', '')}
            </p>
          </div>
        </div>

        <div className="px-6">
          <div className="flex gap-2 rounded-xl bg-[color:var(--s2)] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors',
                activeTab === 'settings'
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <SettingsIcon className="size-4" />
              Sync
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('advanced')}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors',
                activeTab === 'advanced'
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <Zap className="size-4" />
              Advanced
            </button>
          </div>
        </div>

        <div className="min-h-[300px] p-6">
          {activeTab === 'settings' ? (
            <div className="space-y-6">
              {supportsDealHistory ? (
                <div>
                  <h3 className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--t1)]">
                    <CalendarRange className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Deal history window
                  </h3>
                  <p className="mb-4 text-xs leading-relaxed text-[color:var(--t2)]">
                    How far back to pull deals, stages, and objections on each sync. Default was 90 days , set a
                    custom range if you need more pipeline context.
                  </p>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {CRM_SYNC_TIMELINE_PRESETS.map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => {
                          setSyncTimelineDays(days)
                          setCustomDaysInput(String(days))
                        }}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-colors',
                          syncTimelineDays === days
                            ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                            : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>
                  <label className="mb-2 block text-sm font-semibold text-[color:var(--t1)]">Custom range (days)</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={CRM_SYNC_TIMELINE_MIN_DAYS}
                      max={CRM_SYNC_TIMELINE_MAX_DAYS}
                      value={customDaysInput}
                      onChange={(e) => setCustomDaysInput(e.target.value)}
                      onBlur={applyCustomDays}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          applyCustomDays()
                        }
                      }}
                      className={cn(
                        'w-full rounded-xl border bg-[color:var(--s3)] px-4 py-3 text-sm text-[color:var(--t1)] outline-none',
                        !isPreset && 'border-[color:var(--blue)] ring-2 ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]',
                        isPreset && 'border-[color:var(--line2)] focus:border-[color:var(--blue)]',
                      )}
                    />
                    <button
                      type="button"
                      onClick={applyCustomDays}
                      className="shrink-0 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                    >
                      Apply
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-[color:var(--t3)]">
                    {CRM_SYNC_TIMELINE_MIN_DAYS}, {CRM_SYNC_TIMELINE_MAX_DAYS} days · next sync uses{' '}
                    <span className="font-semibold text-[color:var(--t2)]">{formatSyncTimelineLabel(syncTimelineDays)}</span>
                  </p>
                </div>
              ) : null}

              <div>
                <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--t1)]">
                  Automatic sync
                </h3>
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={Boolean(autoSync)}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    className="mt-1 size-4 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-[color:var(--t1)]">Enable automatic synchronization</p>
                    <p className="mt-1 text-xs text-[color:var(--t2)]">
                      Refresh CRM data on a schedule using the history window above
                    </p>
                  </div>
                </label>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[color:var(--t1)]">Sync frequency</label>
                <select
                  value={syncFrequency ?? 'Every 1 hour'}
                  onChange={(e) => setSyncFrequency(e.target.value)}
                  disabled={!autoSync}
                  className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3 text-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option>Every 15 minutes</option>
                  <option>Every 30 minutes</option>
                  <option>Every 1 hour</option>
                  <option>Every 3 hours</option>
                  <option>Every 24 hours</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--t1)]">
                  Connection health
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[color:var(--t2)]">API status</span>
                    <span
                      className={cn(
                        'font-semibold',
                        apiHealthy ? 'text-[color:var(--blue)]' : 'text-destructive',
                      )}
                    >
                      {apiHealthy ? 'Healthy' : 'Error'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4">
                <div className="mb-3 flex gap-3">
                  <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden />
                  <div>
                    <h4 className="text-sm font-bold text-[color:var(--t1)]">Disconnect CRM</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
                      Stop syncing and remove access to accounts.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDisconnectConfirm(true)}
                  className="w-full rounded-lg bg-destructive py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Disconnect CRM
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3 border-t border-[color:var(--line2)] px-6 py-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {isSaving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </CrmModalShell>

      <CrmModalShell
        isOpen={showDisconnectConfirm}
        onClose={() => !isDeleting && setShowDisconnectConfirm(false)}
        panelClassName="max-w-md"
        zIndex="nested"
      >
        <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-6 py-5">
          <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[color:var(--t1)]">
            Confirm disconnect
          </h2>
          <button
            type="button"
            onClick={() => setShowDisconnectConfirm(false)}
            disabled={isDeleting}
            className="rounded-lg p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <p className="mb-2 text-sm font-semibold text-[color:var(--t1)]">
              Are you sure you want to disconnect {provider}?
            </p>
            <ul className="list-inside list-disc space-y-1 text-xs text-[color:var(--t2)]">
              <li>Automatic syncing will stop immediately.</li>
              <li>Access to CRM data will be revoked.</li>
              <li>Stored credentials will be deleted.</li>
            </ul>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setShowDisconnectConfirm(false)}
              disabled={isDeleting}
              className="flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={isDeleting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isDeleting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <X className="size-4" />}
              {isDeleting ? 'Disconnecting…' : 'Yes, disconnect'}
            </button>
          </div>
        </div>
      </CrmModalShell>
    </>
  )
}
