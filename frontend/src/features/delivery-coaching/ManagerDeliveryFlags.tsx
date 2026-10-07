'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';

type SkillNote = {
  rep_name: string;
  summary: string | null;
  tip_shown: string | null;
  flagged_events: string[];
};

export function ManagerDeliveryFlags({ repId }: { repId: string }) {
  const [note, setNote] = useState<SkillNote | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api.get<SkillNote>(`/api/delivery-coaching/reps/${repId}`).then((res) => {
      if (cancelled || res.error || !res.data?.summary) return;
      setNote(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [repId]);

  if (!note?.summary) return null;

  return (
    <section
      aria-label="Delivery flags"
      className="rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--amber)_8%,var(--s2))] px-4 py-3"
    >
      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{note.summary}</p>
      {note.tip_shown ? (
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">Tip already shown: {note.tip_shown}</p>
      ) : null}
    </section>
  );
}
