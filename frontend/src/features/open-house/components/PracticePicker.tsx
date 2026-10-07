'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { ARCHETYPES, archetypeLabel, startPractice } from '@/features/open-house/api';

export function PracticePicker({ listingId }: { listingId: string }) {
  const router = useRouter();
  const [archetype, setArchetype] = useState<string>(ARCHETYPES[0]);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function begin(mode: 'live_open_house' | 'historical_practice') {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const session = await startPractice(listingId, archetype, mode);
      if (session.mode_label) setNotice(session.mode_label);
      router.push(session.training_path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start practice.');
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[color:var(--t2)]">
        The voice room is the same practice call you already use. This visitor only knows facts from the frozen brief.
      </p>
      <div className="flex flex-wrap gap-2">
        {ARCHETYPES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setArchetype(item)}
            className={cn(
              'rounded-lg border px-3 py-2 text-sm capitalize',
              item === archetype
                ? 'border-[color:var(--blue)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                : 'border-[color:var(--line)] text-[color:var(--t1)]',
            )}
          >
            {archetypeLabel(item)}
          </button>
        ))}
      </div>
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-wrap gap-2 p-4')}>
        <button
          type="button"
          disabled={pending}
          onClick={() => void begin('live_open_house')}
          className="rounded-lg border border-[color:var(--blue)] bg-[color:var(--s2)] px-3 py-2 text-sm font-medium disabled:opacity-60"
        >
          {pending ? 'Checking the listing…' : 'Start live open house'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => void begin('historical_practice')}
          className="rounded-lg border border-[color:var(--line)] px-3 py-2 text-sm font-medium disabled:opacity-60"
        >
          Start historical practice
        </button>
      </div>
      {notice ? <p className="text-sm text-[color:var(--t1)]">{notice}</p> : null}
      {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
    </div>
  );
}
