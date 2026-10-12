'use client'

import { AlertCircle, CheckCircle2, Clock3, Hash, Inbox } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { WorkspaceProviderId, WorkspaceSyncOutcome } from '@/features/workspace/api'
import { workspaceProviderMeta } from '@/features/workspace/workspaceProviderMeta'
import { cn } from '@/lib/utils'

type WorkspaceSyncResultModalProps = {
  open: boolean
  onClose: () => void
  provider: WorkspaceProviderId
  result: WorkspaceSyncOutcome | null
}

function formatWhen(iso?: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function WorkspaceSyncResultModal({
  open,
  onClose,
  provider,
  result,
}: WorkspaceSyncResultModalProps) {
  const meta = workspaceProviderMeta(provider)
  const Icon = meta.icon
  const failed = result?.status === 'failed'
  const timedOut = result?.status === 'timeout'
  const ingested = result?.eventsIngested ?? 0
  const events = result?.events ?? []
  const tone = failed ? 'danger' : timedOut ? 'wait' : 'ok'

  const title = failed
    ? `${meta.label} did not finish`
    : timedOut
      ? `${meta.label} is still syncing`
      : ingested === 0
        ? `No new ${meta.label} items`
        : `${meta.label} synced`

  const description = failed
    ? result?.error || 'Check the connection and try Sync now again.'
    : timedOut
      ? 'This is taking longer than usual. You can close this and check the card in a moment.'
      : ingested === 0
        ? 'The connection is working. Nothing new was available to pull.'
        : `Pulled ${ingested} item${ingested === 1 ? '' : 's'} into coaching.`

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        overlayClassName="bg-black/60 backdrop-blur-sm"
        className={cn(
          'gap-0 overflow-hidden border border-[color:var(--line2)] bg-[color:var(--s2)] p-0',
          'shadow-[0_24px_60px_rgba(0,0,0,0.35)] sm:max-w-lg',
        )}
      >
        <div
          className={cn(
            'h-1 w-full',
            tone === 'danger' && 'bg-[color:var(--r)]',
            tone === 'wait' && 'bg-amber-400',
            tone === 'ok' && 'bg-[color:var(--blue)]',
          )}
          aria-hidden
        />

        <DialogHeader className="space-y-0 px-6 pt-5 text-left">
          <div className="flex items-start gap-3 pr-8">
            <span
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-2xl',
                meta.iconWrap,
              )}
              aria-hidden
            >
              <Icon className={cn('size-5', meta.iconColor)} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
                  {title}
                </DialogTitle>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em]',
                    tone === 'danger' &&
                      'bg-[color:color-mix(in_oklab,var(--r)_14%,transparent)] text-[color:var(--r)]',
                    tone === 'wait' &&
                      'bg-[color:color-mix(in_oklab,#f59e0b_16%,transparent)] text-amber-700 dark:text-amber-300',
                    tone === 'ok' &&
                      'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)]',
                  )}
                >
                  {tone === 'danger' ? (
                    <AlertCircle className="size-3" aria-hidden />
                  ) : tone === 'wait' ? (
                    <Clock3 className="size-3" aria-hidden />
                  ) : (
                    <CheckCircle2 className="size-3" aria-hidden />
                  )}
                  {failed ? 'Failed' : timedOut ? 'Running' : 'Done'}
                </span>
              </div>
              <DialogDescription className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="px-6 pb-1 pt-4">
          {!failed && events.length > 0 ? (
            <ul className="max-h-[min(52vh,420px)] space-y-2 overflow-y-auto pr-1">
              {events.map((event) => {
                const when = formatWhen(event.occurred_at)
                const channel = event.channel_name?.trim()
                return (
                  <li
                    key={event.id}
                    className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      {channel ? (
                        <span className="inline-flex min-w-0 items-center gap-1 text-sn-xs font-medium text-[color:var(--blue)]">
                          <Hash className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">{channel.replace(/^#/, '')}</span>
                        </span>
                      ) : (
                        <span className="text-sn-xs text-[color:var(--t3)]">Message</span>
                      )}
                      {when ? (
                        <span className="shrink-0 text-[11px] text-[color:var(--t3)]">{when}</span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                      {event.snippet?.trim() || 'No preview for this item.'}
                    </p>
                    {event.actor_email ? (
                      <p className="mt-2 truncate text-sn-xs text-[color:var(--t3)]">{event.actor_email}</p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s3)] text-[color:var(--t3)]">
                <Inbox className="size-4" aria-hidden />
              </span>
              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {failed
                  ? 'Nothing was saved from this attempt.'
                  : 'New messages and files will show here after the next sync.'}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="mt-4 flex flex-row justify-end gap-2 rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4">
          <Button
            type="button"
            onClick={onClose}
            className="min-w-[96px] rounded-lg bg-[color:var(--blue)] text-white hover:brightness-110"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
