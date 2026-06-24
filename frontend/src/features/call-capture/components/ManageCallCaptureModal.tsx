'use client'

import { useState } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { CrmModalShell } from '@/features/crm/components/CrmModalShell'
import { CALL_CAPTURE_LINK } from '@/features/call-capture/labels'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import type { CallCaptureConnection, CallCaptureProviderId } from '@/features/call-capture/api'
import { cn } from '@/lib/utils'

export type CallCaptureSettings = {
  autoJoinGoogleMeet?: boolean
}

type ManageCallCaptureModalProps = {
  isOpen: boolean
  onClose: () => void
  providerId: CallCaptureProviderId
  connection: CallCaptureConnection
  onDisconnect: () => Promise<void>
  onUpdateSettings: (settings: CallCaptureSettings) => Promise<void>
}

const statCardClass =
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4'

function formatLastCall(iso?: string | null) {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Never'
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function ManageCallCaptureModal({
  isOpen,
  onClose,
  providerId,
  connection,
  onDisconnect,
  onUpdateSettings,
}: ManageCallCaptureModalProps) {
  const meta = callCaptureProviderMeta(providerId)
  const supportsAutoJoin = providerId === 'google_meet'

  const [autoJoin, setAutoJoin] = useState(Boolean(connection.config?.auto_join_google_meet))
  const [isSaving, setIsSaving] = useState(false)
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false)
  const [isDisconnecting, setIsDisconnecting] = useState(false)

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await onUpdateSettings({
        autoJoinGoogleMeet: supportsAutoJoin ? autoJoin : undefined,
      })
      onClose()
    } catch (error) {
      console.error('Failed to save call capture settings:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setIsDisconnecting(true)
    try {
      await onDisconnect()
      setShowDisconnectConfirm(false)
      onClose()
    } catch (error) {
      console.error('Failed to disconnect call provider:', error)
    } finally {
      setIsDisconnecting(false)
    }
  }

  const healthy = connection.status === 'connected' || connection.status === 'pending'

  return (
    <>
      <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="max-w-lg">
        <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-6 py-5">
          <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[color:var(--t1)]">
            {meta.label} settings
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

        <div className="grid grid-cols-2 gap-3 p-6">
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Status</p>
            <p className={cn('text-lg font-bold', healthy ? 'text-[color:var(--blue)]' : 'text-amber-400')}>
              {healthy ? 'Connected' : connection.status}
            </p>
          </div>
          <div className={statCardClass}>
            <p className="mb-1 text-xs font-medium text-[color:var(--t3)]">Last call</p>
            <p className="text-lg font-bold text-[color:var(--t1)]">{formatLastCall(connection.last_call_at)}</p>
          </div>
        </div>

        <div className="space-y-6 px-6 pb-6">
          {supportsAutoJoin ? (
            <div>
              <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--t1)]">
                Calendar auto-join
              </h3>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                <input
                  type="checkbox"
                  checked={autoJoin}
                  onChange={(e) => setAutoJoin(e.target.checked)}
                  className="mt-1 size-4 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[color:var(--t1)]">
                    {CALL_CAPTURE_LINK.autoJoinGoogleMeetLabel}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
                    {CALL_CAPTURE_LINK.autoJoinGoogleMeetHint}
                  </p>
                </div>
              </label>
            </div>
          ) : (
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
              <p className="text-sm font-semibold text-[color:var(--t1)]">Connection active</p>
              <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
                Your {meta.label} connection is ready. The AI bot will join calls automatically when scheduled
                or when you send it to a meeting link below the provider cards.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <div className="mb-3 flex gap-3">
              <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden />
              <div>
                <h4 className="text-sm font-bold text-[color:var(--t1)]">Disconnect provider</h4>
                <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
                  Stop capturing calls from {meta.label}. You can reconnect anytime.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDisconnectConfirm(true)}
              className="w-full rounded-lg bg-destructive py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              Disconnect
            </button>
          </div>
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
            onClick={() => void handleSave()}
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
        onClose={() => !isDisconnecting && setShowDisconnectConfirm(false)}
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
            disabled={isDisconnecting}
            className="rounded-lg p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="p-6">
          <p className="mb-6 text-sm leading-relaxed text-[color:var(--t2)]">
            Disconnect {meta.label}? Call capture and auto-join will stop until you connect again.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setShowDisconnectConfirm(false)}
              disabled={isDisconnecting}
              className="flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              disabled={isDisconnecting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isDisconnecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {isDisconnecting ? 'Disconnecting…' : 'Yes, disconnect'}
            </button>
          </div>
        </div>
      </CrmModalShell>
    </>
  )
}
