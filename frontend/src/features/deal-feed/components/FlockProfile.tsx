'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addReaction, credFor, listDrops, removeDrop, removeReaction, trackUser, untrackUser } from '@/features/deal-feed/api';
import { CredLedger } from '@/features/deal-feed/components/CredLedger';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { floorName } from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';

export function FlockProfile({ userId }: { userId: string }) {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const cred = useQuery({
    queryKey: ['flock', 'cred', userId],
    queryFn: () => credFor(userId),
    enabled: role != null,
  });
  const drops = useQuery({
    queryKey: ['flock', 'drops', 'author', userId],
    queryFn: () => listDrops(undefined, userId),
    enabled: role != null,
  });
  const [error, setError] = useState<string | null>(null);

  const react = useMutation({
    mutationFn: ({ id, kind, remove }: { id: string; kind: string; remove: boolean }) =>
      remove ? removeReaction(id, kind) : addReaction(id, kind),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops', 'author', userId] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeDrop(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
  });
  const track = useMutation({
    mutationFn: () => (cred.data?.tracking ? untrackUser(userId) : trackUser(userId)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'cred', userId] }),
    onError: (err: Error) => setError(err.message),
  });
  return (
    <FlockShell>
      <Link href="/flock" className="text-sm text-[color:var(--t2)]">
        {flockCopy.back}
      </Link>
      {cred.isLoading ? <p className="text-sm text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {cred.isError ? <p className="text-sm">{flockCopy.loadError}</p> : null}
      {cred.data ? (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-sn-xl font-bold text-[color:var(--t1)]">{cred.data.name}</h1>
            {cred.data.can_track ? (
              <button type="button" className={flockButtonClass(cred.data.tracking)} onClick={() => track.mutate()}>
                {cred.data.tracking ? flockCopy.tracking : flockCopy.track(floorName(cred.data.name))}
              </button>
            ) : null}
          </header>
          <CredLedger total={cred.data.total} entries={cred.data.entries} />
        </>
      ) : null}
      {error ? <p className="text-sm">{error}</p> : null}
      <h2 className="text-base font-semibold">{flockCopy.drops}</h2>
      <div className="flex flex-col gap-4">
        {(drops.data?.drops ?? []).map((drop) => (
          <DropCard
            key={drop.id}
            drop={drop}
            onToggle={(kind) => react.mutate({ id: drop.id, kind, remove: drop.my_reactions.includes(kind) })}
            onRemove={() => remove.mutate(drop.id)}
          />
        ))}
      </div>
    </FlockShell>
  );
}
