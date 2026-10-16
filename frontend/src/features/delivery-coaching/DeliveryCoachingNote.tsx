'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';
import { humanizeDisplayText } from '@/lib/copy/humanize';

type RepNote = {
  message: string | null;
  message_id: string | null;
  helpful: boolean | null;
  pace_note: string | null;
  can_say_not_me: boolean;
};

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
    <section
      aria-label="What to try on the next call"
      className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3"
    >
      {note.message ? (
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">{humanizeDisplayText(note.message)}</p>
      ) : null}
      {note.pace_note ? (
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{humanizeDisplayText(note.pace_note)}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {note.message ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void markHelpful(true)}
              className="rounded-full border border-[color:var(--line2)] px-3 py-1 text-sn-xs font-semibold text-[color:var(--t1)] disabled:opacity-50"
              aria-pressed={note.helpful === true}
            >
              This helped
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void markHelpful(false)}
              className="rounded-full border border-[color:var(--line2)] px-3 py-1 text-sn-xs font-semibold text-[color:var(--t1)] disabled:opacity-50"
              aria-pressed={note.helpful === false}
            >
              Not helpful
            </button>
          </>
        ) : null}
        {note.can_say_not_me ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void notMe()}
            className="rounded-full border border-[color:var(--line2)] px-3 py-1 text-sn-xs font-semibold text-[color:var(--t2)] disabled:opacity-50"
          >
            This doesn&apos;t sound like me
          </button>
        ) : null}
      </div>
    </section>
  );
}
