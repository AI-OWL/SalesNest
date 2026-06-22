'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  Database,
  Loader2,
  RefreshCw,
  Settings as SettingsIcon,
  X,
  Zap,
} from 'lucide-react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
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
import { crmProviderMeta } from '@/features/crm/crmProviderMeta'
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

function SettingCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4', className)}>
      {children}
    </div>
  )
}

function StatTile({
  label,
  value,
  valueClassName,
  icon: Icon,
}: {
  label: string
  value: string
  valueClassName?: string
  icon: typeof Database
}) {
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-3.5">
      <div className="mb-2 flex items-center gap-1.5">
        <Icon className="size-3.5 text-[color:var(--t3)]" aria-hidden />
        <p className="text-[11px] font-medium uppercase tracking-wider text-[color:var(--t3)]">{label}</p>
      </div>
      <p className={cn('text-[15px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]', valueClassName)}>
        {value}
      </p>
    </div>
  )
}

function tabPillClass(selected: boolean) {
  return cn(
    'inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-semibold transition-all duration-150',
    selected
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  )
}

export function ManageCRMModal({
  isOpen,
  onClose,
  connection,
  provider,
  onDisconnect,
  onUpdateSettings,
}: ManageCRMModalProps) {
  const meta = crmProviderMeta(provider)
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
  const isSyncing = connection.status === 'syncing'
  const statusLabel = apiHealthy
    ? 'Connected'
    : isSyncing
      ? 'Syncing…'
      : connection.status === 'error'
        ? 'Error'
        : 'Disconnected'
  const statusColor = apiHealthy
    ? 'text-[#30d158]'
    : isSyncing
      ? 'text-[color:var(--blue)]'
      : connection.status === 'error'
        ? 'text-amber-400'
        : 'text-[color:var(--t3)]'

  return (
    <>
      <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="max-w-xl">
        <div className="flex max-h-[min(88vh,760px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5">
            <div className="flex min-w-0 items-start gap-3.5">
              <div
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-xl border',
                  meta.accentWrap,
                )}
                style={{ borderColor: meta.logoBorder }}
                aria-hidden
              >
                <span className="text-[12px] font-bold tracking-tight" style={{ color: meta.logoColor }}>
                  {meta.initials}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                  CRM settings
                </p>
                <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[color:var(--t1)]">{meta.label}</h2>
                <p className={cn('mt-1.5 text-[13px] leading-relaxed', DNA_CARD_MUTED)}>
                  Control sync schedule, deal history, and connection health.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="sn-scrollbar-none flex-1 overflow-y-auto">
            <div className="grid grid-cols-2 gap-2.5 px-6 pt-5 sm:grid-cols-4">
              <StatTile
                label="Status"
                value={statusLabel}
                valueClassName={statusColor}
                icon={CheckCircle2}
              />
              <StatTile
                label="Deals"
                value={String(connection.last_sync_deals_count || 0)}
                icon={Database}
              />
              <StatTile label="Last sync" value={formatTimeAgo(connection.last_sync_at)} icon={Clock} />
              <StatTile
                label={supportsDealHistory ? 'History' : 'Frequency'}
                value={
                  supportsDealHistory
                    ? formatSyncTimelineLabel(syncTimelineDays)
                    : (syncFrequency ?? 'Every 1 hour').replace('Every ', '')
                }
                icon={supportsDealHistory ? CalendarRange : RefreshCw}
              />
            </div>

            <div className="px-6 pt-5">
              <div
                role="tablist"
                aria-label="CRM settings sections"
                className="inline-flex w-full items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'settings'}
                  onClick={() => setActiveTab('settings')}
                  className={tabPillClass(activeTab === 'settings')}
                >
                  <SettingsIcon className="size-3.5" aria-hidden />
                  Sync
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'advanced'}
                  onClick={() => setActiveTab('advanced')}
                  className={tabPillClass(activeTab === 'advanced')}
                >
                  <Zap className="size-3.5" aria-hidden />
                  Advanced
                </button>
              </div>
            </div>

            <div className="space-y-4 px-6 py-5">
              {activeTab === 'settings' ? (
                <>
                  {supportsDealHistory ? (
                    <SettingCard>
                      <h3 className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
                        <CalendarRange className="size-4 text-[color:var(--blue)]" aria-hidden />
                        Deal history window
                      </h3>
                      <p className={cn('mb-4 text-[12px] leading-relaxed', DNA_CARD_MUTED)}>
                        How far back to pull deals, stages, and objections on each sync.
                      </p>
                      <div className="mb-4 flex flex-wrap gap-2">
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
                                ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]'
                                : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                            )}
                          >
                            {days}d
                          </button>
                        ))}
                      </div>
                      <label className="mb-2 block text-[12px] font-semibold text-[color:var(--t1)]">
                        Custom range (days)
                      </label>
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
                            'w-full rounded-xl border bg-[color:var(--s1)] px-3.5 py-2.5 text-sm text-[color:var(--t1)] outline-none',
                            !isPreset
                              ? 'border-[color:var(--blue)] ring-2 ring-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]'
                              : 'border-[color:var(--line2)] focus:border-[color:var(--blue)]',
                          )}
                        />
                        <button
                          type="button"
                          onClick={applyCustomDays}
                          className="shrink-0 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                        >
                          Apply
                        </button>
                      </div>
                      <p className="mt-2 text-[11px] text-[color:var(--t3)]">
                        {CRM_SYNC_TIMELINE_MIN_DAYS}–{CRM_SYNC_TIMELINE_MAX_DAYS} days · next sync uses{' '}
                        <span className="font-semibold text-[color:var(--t2)]">
                          {formatSyncTimelineLabel(syncTimelineDays)}
                        </span>
                      </p>
                    </SettingCard>
                  ) : null}

                  <SettingCard>
                    <h3 className="mb-4 text-[13px] font-semibold text-[color:var(--t1)]">Automatic sync</h3>
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={Boolean(autoSync)}
                        onChange={(e) => setAutoSync(e.target.checked)}
                        className="mt-0.5 size-4 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[color:var(--t1)]">
                          Enable automatic synchronization
                        </p>
                        <p className={cn('mt-1 text-[12px] leading-relaxed', DNA_CARD_MUTED)}>
                          Refresh CRM data on a schedule using your history window
                        </p>
                      </div>
                    </label>
                  </SettingCard>

                  <SettingCard>
                    <label className="mb-2 block text-[13px] font-semibold text-[color:var(--t1)]">
                      Sync frequency
                    </label>
                    <select
                      value={syncFrequency ?? 'Every 1 hour'}
                      onChange={(e) => setSyncFrequency(e.target.value)}
                      disabled={!autoSync}
                      className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 text-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option>Every 15 minutes</option>
                      <option>Every 30 minutes</option>
                      <option>Every 1 hour</option>
                      <option>Every 3 hours</option>
                      <option>Every 24 hours</option>
                    </select>
                  </SettingCard>
                </>
              ) : (
                <>
                  <SettingCard>
                    <h3 className="mb-3 text-[13px] font-semibold text-[color:var(--t1)]">Connection health</h3>
                    <div className="flex items-center justify-between rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3">
                      <span className={cn('text-[13px]', DNA_CARD_MUTED)}>API status</span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 text-[13px] font-semibold',
                          apiHealthy ? 'text-[#30d158]' : 'text-destructive',
                        )}
                      >
                        <span
                          className={cn('size-2 rounded-full', apiHealthy ? 'bg-[#30d158]' : 'bg-destructive')}
                          aria-hidden
                        />
                        {apiHealthy ? 'Healthy' : 'Error'}
                      </span>
                    </div>
                  </SettingCard>

                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4">
                    <div className="mb-3 flex gap-3">
                      <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden />
                      <div>
                        <h4 className="text-sm font-bold text-[color:var(--t1)]">Disconnect CRM</h4>
                        <p className={cn('mt-1 text-[12px] leading-relaxed', DNA_CARD_MUTED)}>
                          Stop syncing and remove access to {meta.label} data.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDisconnectConfirm(true)}
                      className="w-full rounded-lg bg-destructive py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      Disconnect {meta.label}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex gap-3 border-t border-[color:var(--line2)] px-6 py-5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
            >
              {activeTab === 'settings' ? 'Cancel' : 'Close'}
            </button>
            {activeTab === 'settings' ? (
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                disabled={isSaving}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {isSaving ? 'Saving…' : 'Save changes'}
              </button>
            ) : null}
          </div>
        </div>
      </CrmModalShell>

      <CrmModalShell
        isOpen={showDisconnectConfirm}
        onClose={() => !isDeleting && setShowDisconnectConfirm(false)}
        panelClassName="max-w-md"
        zIndex="nested"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-destructive">Confirm</p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
              Disconnect {meta.label}?
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowDisconnectConfirm(false)}
            disabled={isDeleting}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <ul className="space-y-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                Automatic syncing will stop immediately.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                Access to CRM data will be revoked.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                Stored credentials will be deleted.
              </li>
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
              onClick={() => void handleDisconnect()}
              disabled={isDeleting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isDeleting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {isDeleting ? 'Disconnecting…' : 'Yes, disconnect'}
            </button>
          </div>
        </div>
      </CrmModalShell>
    </>
  )
}
