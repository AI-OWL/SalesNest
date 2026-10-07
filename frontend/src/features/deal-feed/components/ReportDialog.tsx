'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { reportContent, type ReportTarget } from '@/features/deal-feed/api';
import { MAX_REPORT_REASON, reportReasonReady } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';

/** Sends a Drop or Reply to the SalesNest team. Reporting the same thing twice is a no-op on the server. */
export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTarget;
  targetId: string;
}) {
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setSent(false);
      setError(null);
    }
  }, [open]);

  async function submit() {
    if (!reportReasonReady(reason)) {
      setError(flockCopy.reportTooShort);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await reportContent(targetType, targetId, reason.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : flockCopy.loadError);
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !sending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{flockCopy.reportTitle}</DialogTitle>
          <DialogDescription>{sent ? flockCopy.reportSent : flockCopy.reportHint}</DialogDescription>
        </DialogHeader>
        {sent ? null : (
          <>
            <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
              {flockCopy.reportReason}
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={MAX_REPORT_REASON}
                rows={4}
                disabled={sending}
                className="w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2 text-base"
              />
            </label>
            <p className="text-right text-xs tabular-nums text-[color:var(--t2)]">{flockCopy.reportCount(reason.length)}</p>
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm text-[color:var(--t1)]">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          {sent ? (
            <Button type="button" onClick={() => onOpenChange(false)}>
              {flockCopy.reportClose}
            </Button>
          ) : (
            <>
              <Button type="button" variant="ghost" disabled={sending} onClick={() => onOpenChange(false)}>
                {flockCopy.cancel}
              </Button>
              <Button type="button" disabled={sending || !reason.trim()} onClick={() => void submit()}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
                {sending ? flockCopy.reportSending : flockCopy.reportSend}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
