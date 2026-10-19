'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { PostCallBanner } from '@/components/training/PostCallBanner';
import { cn } from '@/lib/utils';

type RepNote = {
  message: string | null;
  message_id: string | null;
  helpful: boolean | null;
  pace_note: string | null;
  can_say_not_me: boolean;
};

const pillClass = cn(
  'rounded-full px-3 py-1.5 text-sn-xs font-semibold transition-colors disabled:opacity-50',
  'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] text-[color:var(--t1)]',
  'hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))]',
);

const pillMutedClass = cn(
  pillClass,
  'bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
);

export function DeliveryCoachingNote({ sessionId }: { sessionId: string }) {
  const [note, setNote] = useState<RepNote | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void api.get<RepNote>(`/api/delivery-coaching/sessions/${sessionId}`).then((res) => {
      if (cancelled || res.error || !res.data) return;
      setNote(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!note || (!note.message && !note.pace_note)) return null;

  const message = note.message ? humanizeDisplayText(note.message) : '';
  const paceNote = note.pace_note ? humanizeDisplayText(note.pace_note) : '';

  async function markHelpful(helpful: boolean) {
    if (!note?.message_id || busy) return;
    setBusy(true);
    const res = await api.post<{ helpful: boolean }>(
      `/api/delivery-coaching/sessions/${sessionId}/helpful`,
      { helpful },
    );
    setBusy(false);
    if (!res.error) setNote({ ...note, helpful });
  }

  async function notMe() {
    if (busy || !note) return;
    setBusy(true);
    const res = await api.post('/api/delivery-coaching/me/not-me', {});
    setBusy(false);
    if (!res.error) setNote({ ...note, pace_note: null, can_say_not_me: false });
  }

  return (
    <PostCallBanner
      variant="insight"
      title="For your next call"
      description={message || paceNote || undefined}
      body={
        message && paceNote ? (
          <p className="text-sn-sm text-[color:var(--t3)]">{paceNote}</p>
        ) : undefined
      }
    >
      {note.message ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => void markHelpful(true)}
            className={pillClass}
            aria-pressed={note.helpful === true}
          >
            This helped
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void markHelpful(false)}
            className={pillMutedClass}
            aria-pressed={note.helpful === false}
          >
            Not helpful
          </button>
        </>
      ) : null}
      {note.can_say_not_me ? (
        <button type="button" disabled={busy} onClick={() => void notMe()} className={pillMutedClass}>
          This doesn&apos;t sound like me
        </button>
      ) : null}
    </PostCallBanner>
  );
}
