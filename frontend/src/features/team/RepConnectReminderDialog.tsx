'use client'

import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RepWorkspaceConnectDraft } from '@/features/team/teamConnectionsApi'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type RepConnectReminderDialogProps = {
  open: boolean
  loading: boolean
  sending: boolean
  draft: RepWorkspaceConnectDraft | null
  title: string
  body: string
  onTitleChange: (value: string) => void
  onBodyChange: (value: string) => void
  onClose: () => void
  onSend: () => void
}

export function RepConnectReminderDialog({
  open,
  loading,
  sending,
  draft,
  title,
  body,
  onTitleChange,
  onBodyChange,
  onClose,
  onSend,
}: RepConnectReminderDialogProps) {
  const canSend = Boolean(draft) && title.trim().length > 0 && body.trim().length > 0 && !loading && !sending

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send connection reminder</DialogTitle>
          <DialogDescription className="text-[color:var(--t2)]">
            Review the message below. The rep will receive it in their inbox with a link to Connected apps.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[color:var(--t2)]">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading draft…
          </div>
        ) : draft ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Recipient
              </p>
              <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">{draft.rep_name}</p>
              {draft.rep_email ? (
                <p className="text-[12px] text-[color:var(--t3)]">{draft.rep_email}</p>
              ) : null}
              {draft.missing_provider_labels.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {draft.missing_provider_labels.map((label) => (
                    <span
                      key={label}
                      className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--t2)]"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[color:var(--t2)]">Inbox title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => onTitleChange(e.target.value)}
                  maxLength={200}
                  className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] text-[color:var(--t1)] outline-none focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[color:var(--t2)]">Message</span>
                <textarea
                  value={body}
                  onChange={(e) => onBodyChange(e.target.value)}
                  maxLength={1200}
                  rows={5}
                  className={cn(
                    'w-full resize-y rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5',
                    'text-[13px] leading-relaxed text-[color:var(--t1)] outline-none',
                    'focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20',
                  )}
                />
                <span className="text-[11px] text-[color:var(--t3)]">{body.length}/1200</span>
              </label>
            </div>

            <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)]/60 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Preview
              </p>
              <p className="mt-2 text-[13px] font-semibold text-[color:var(--t1)]">{title || '—'}</p>
              <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[color:var(--t2)]">
                {body || '—'}
              </p>
              <p className="mt-2 text-[11px] font-medium text-[color:var(--blue)]">
                {draft.action_label} →
              </p>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="button" disabled={!canSend} onClick={onSend}>
            {sending ? <Loader2 className="size-4 animate-spin" /> : 'Send reminder'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
