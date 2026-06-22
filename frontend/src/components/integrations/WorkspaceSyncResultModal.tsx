'use client'

import { AlertCircle, CheckCircle2, MessageSquare } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { WorkspaceSyncOutcome } from '@/features/workspace/api'
import { workspaceProviderMeta } from '@/features/workspace/workspaceProviderMeta'
import type { WorkspaceProviderId } from '@/features/workspace/api'
import { UpcomingMeetingsPanel } from '@/features/call-capture/components/UpcomingMeetingsPanel'

type WorkspaceSyncResultModalProps = {
  open: boolean
  onClose: () => void
  provider: WorkspaceProviderId
  result: WorkspaceSyncOutcome | null
  calendarRefreshKey?: number
}

export function WorkspaceSyncResultModal({
  open,
  onClose,
  provider,
  result,
  calendarRefreshKey = 0,
}: WorkspaceSyncResultModalProps) {
  const label = workspaceProviderMeta(provider).label
  const failed = result?.status === 'failed'
  const timedOut = result?.status === 'timeout'
  const ingested = result?.eventsIngested ?? 0
  const events = result?.events ?? []

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-hidden border-[color:var(--line2)] bg-[color:var(--s1)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[color:var(--t1)]">
            {failed ? (
              <AlertCircle className="size-5 text-destructive" aria-hidden />
            ) : (
              <CheckCircle2 className="size-5 text-[color:var(--blue)]" aria-hidden />
            )}
            {failed ? `${label} sync failed` : timedOut ? `${label} sync in progress` : `${label} sync complete`}
          </DialogTitle>
          <DialogDescription className="text-[color:var(--t2)]">
            {failed
              ? result?.error || 'Something went wrong during sync.'
              : timedOut
                ? 'Sync is still running. Check back in a moment or refresh connections.'
                : provider === 'google_calendar'
                  ? 'Calendar sync finished. Your upcoming meetings for the next few days are listed below.'
                  : ingested === 0
                    ? 'Sync finished but no new messages were ingested. Post a new message in a channel the bot can access, then sync again.'
                    : `${ingested} item${ingested === 1 ? '' : 's'} ingested into the coaching pipeline.`}
          </DialogDescription>
        </DialogHeader>

        {provider === 'google_calendar' && !failed && !timedOut ? (
          <UpcomingMeetingsPanel embedded className="px-1" refreshKey={calendarRefreshKey} />
        ) : null}

        {provider !== 'google_calendar' && !failed && events.length > 0 ? (
          <div className="max-h-[min(50vh,360px)] overflow-y-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
            <ul className="divide-y divide-[color:var(--line2)]">
              {events.map((event) => (
                <li key={event.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <MessageSquare className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    <div className="min-w-0 flex-1">
                      {event.channel_name ? (
                        <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                          {event.channel_name}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--t1)]">
                        {event.snippet || '(no preview)'}
                      </p>
                      {event.actor_email ? (
                        <p className="mt-1 text-[11px] text-[color:var(--t3)]">{event.actor_email}</p>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" onClick={onClose} className="rounded-lg">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
