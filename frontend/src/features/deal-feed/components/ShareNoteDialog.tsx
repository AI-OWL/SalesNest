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
import { sharePost, updateShareNote } from '@/features/deal-feed/api';
import { MAX_SHARE_NOTE_CHARS } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';

/** Creates the Share with a note, or edits the note on an existing Share. Never makes a second Share. */
export function ShareNoteDialog({
  open,
  onOpenChange,
  postId,
  alreadyShared,
  currentNote,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  postId: string;
  alreadyShared: boolean;
  currentNote: string | null;
  onSaved: () => void;
}) {
  const [note, setNote] = useState(currentNote ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote(currentNote ?? '');
      setError(null);
    }
  }, [open, currentNote]);

  async function submit() {
    const cleaned = note.trim() ? note.trim() : null;
    setSaving(true);
    setError(null);
    try {
      if (alreadyShared) await updateShareNote(postId, cleaned);
      else await sharePost(postId, cleaned);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : flockCopy.shareFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{alreadyShared ? flockCopy.editShareNote : flockCopy.shareNoteTitle}</DialogTitle>
          <DialogDescription>{flockCopy.shareNoteLede}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
          {flockCopy.shareNoteLabel}
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_SHARE_NOTE_CHARS}
            rows={4}
            placeholder={flockCopy.shareNotePlaceholder}
            className="w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2 text-base"
          />
        </label>
        <div className="flex justify-between text-xs text-[color:var(--t2)]">
          <span>{flockCopy.shareNoteHelp}</span>
          <span className="tabular-nums">{flockCopy.shareNoteCount(note.length)}</span>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-[color:var(--t1)]">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            {flockCopy.cancel}
          </Button>
          <Button type="button" disabled={saving} onClick={() => void submit()}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
            {alreadyShared ? flockCopy.shareNoteSave : flockCopy.shareNoteSubmit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
