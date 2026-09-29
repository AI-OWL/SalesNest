'use client'

import { AlertCircle, CheckCircle2, Clock3, MessageSquare } from 'lucide-react'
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
import { cn } from '@/lib/utils'

type WorkspaceSyncResultModalProps = {
  open: boolean
  onClose: () => void
  provider: WorkspaceProviderId
  result: WorkspaceSyncOutcome | null
}

export function WorkspaceSyncResultModal({
  open,
  onClose,
  provider,
  result,
}: WorkspaceSyncResultModalProps) {
  const label = workspaceProviderMeta(provider).label
  const failed = result?.status === 'failed'
  const timedOut = result?.status === 'timeout'
  const ingested = result?.eventsIngested ?? 0
  const events = result?.events ?? []

  const title = failed
    ? `${label} sync failed`
    : timedOut
      ? `${label} sync in progress`
      : `${label} sync complete`

  const description = failed
    ? result?.error || 'The update did not finish. Check your connection and try again.'
    : timedOut
      ? 'Sync is still running. Check back in a moment or refresh connections.'
      : ingested === 0
        ? 'Sync finished but no new messages were ingested. Post a new message in a channel the bot can access, then sync again.'
        : `${ingested} item${ingested === 1 ? '' : 's'} ingested into the coaching pipeline.`

  const StatusIcon = failed ? AlertCircle : timedOut ? Clock3 : CheckCircle2

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className={cn(
          'gap-0 overflow-hidden border border-[color:var(--line2)] bg-[color:var(--s2)] p-0',
          'shadow-[0_8px_30px_rgba(0,0,0,0.35)] sm:max-w-md',
        )}
      >
        <DialogHeader className="space-y-3 px-6 pt-6 text-left">
          <span
            className={cn(
              'flex size-10 items-center justify-center rounded-full',
              failed
                ? 'bg-[color:color-mix(in_oklab,var(--r)_14%,transparent)]'
                : timedOut
                  ? 'bg-[color:color-mix(in_oklab,#f59e0b_14%,transparent)]'
                  : 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)]',
            )}
            aria-hidden
          >
            <StatusIcon
              className={cn(
                'size-5',
                failed
                  ? 'text-[color:var(--r)]'
                  : timedOut
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[color:var(--blue)]',
              )}
            />
          </span>
          <DialogTitle className="text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {description}
          </DialogDescription>
        </DialogHeader>

        {!failed && events.length > 0 ? (
          <div className="mx-6 mt-4 max-h-[min(50vh,360px)] overflow-y-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
            <ul className="divide-y divide-[color:var(--line2)]">
              {events.map((event) => (
                <li key={event.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <MessageSquare className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    <div className="min-w-0 flex-1">
                      {event.channel_name ? (
                        <p className="text-sn-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">
                          {event.channel_name}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-sn-sm leading-snug text-[color:var(--t1)]">
                        {event.snippet || '(no preview)'}
                      </p>
                      {event.actor_email ? (
                        <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{event.actor_email}</p>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <DialogFooter
          className={cn(
            'mt-5 flex flex-row justify-end gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4',
            '-mx-0 mb-0 rounded-none',
          )}
        >
          <Button
            type="button"
            onClick={onClose}
            className="min-w-[96px] rounded-lg bg-[color:var(--blue)] text-white hover:brightness-110"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
