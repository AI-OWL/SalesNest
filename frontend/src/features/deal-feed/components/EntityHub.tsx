'use client';

import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entityHub, followEntity, removeDrop, unfollowEntity, type Hub, type HubType } from '@/features/deal-feed/api';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { DROP_COLUMN_FRAME, DropColumn, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { useInfiniteSentinel } from '@/features/deal-feed/components/NewsPost';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

/** Everything on the viewer's floors about one company, domain, or #topic. Two people can see different hubs. */
export function EntityHub({ entityType, entityId }: { entityType: HubType; entityId: string }) {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const hubKey = ['flock', 'drops', 'hub', entityType, entityId];
  const hub = useInfiniteQuery({
    queryKey: hubKey,
    queryFn: ({ pageParam }) => entityHub(entityType, entityId, pageParam || undefined),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null,
  });
  const [error, setError] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => removeDrop(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
    onError: (err: Error) => setError(err.message),
  });
  const track = useMutation({
    mutationFn: async (next: boolean): Promise<void> => {
      if (entityType === 'hashtag') return;
      if (next) await followEntity(entityType, entityId);
      else await unfollowEntity(entityType, entityId);
    },
    onMutate: () => setError(null),
    onError: (err: Error) => setError(err.message || flockCopy.trackFailed),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: hubKey }),
  });
  const sentinel = useInfiniteSentinel(() => {
    if (hub.hasNextPage && !hub.isFetchingNextPage) void hub.fetchNextPage();
  }, Boolean(hub.hasNextPage));

  const first: Hub | undefined = hub.data?.pages[0];
  const drops = hub.data?.pages.flatMap((page) => page.drops) ?? [];
  const title = entityType === 'hashtag' ? `#${entityId}` : entityId;

  return (
    <FlockShell>
      <div className={cn(DROP_COLUMN_FRAME, 'overflow-visible')}>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-4 py-3">
          <div className="min-w-0">
            <p className="text-[13px] text-[color:var(--t3)]">{flockCopy.hubLabels[entityType]}</p>
            <h1 className="truncate text-xl font-extrabold text-[color:var(--t1)]">{title}</h1>
            {first ? <p className="text-[13px] text-[color:var(--t3)]">{flockCopy.hubMentions30d(first.mention_count_30d)}</p> : null}
          </div>
          {first?.can_track && entityType !== 'hashtag' ? (
            <button
              type="button"
              className={flockButtonClass(first.tracking)}
              aria-pressed={first.tracking}
              disabled={track.isPending}
              onClick={() => track.mutate(!first.tracking)}
            >
              {first.tracking ? flockCopy.tracking : flockCopy.track(title)}
            </button>
          ) : null}
        </header>
        {error ? (
          <p role="alert" className="px-4 py-3 text-sm text-[color:var(--t1)]">
            {error}
          </p>
        ) : null}
        {hub.isLoading ? <DropSkeletons /> : null}
        {hub.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
            <p className="text-sm text-[color:var(--t2)]">
              {hub.error instanceof Error && hub.error.message ? hub.error.message : flockCopy.hubLoadError}
            </p>
            <button type="button" className={flockButtonClass()} onClick={() => void hub.refetch()}>
              {flockCopy.retry}
            </button>
          </div>
        ) : null}
        {hub.isSuccess && drops.length === 0 ? (
          <p className="px-6 py-12 text-center text-[15px] text-[color:var(--t2)]">{flockCopy.hubEmpty}</p>
        ) : null}
        {drops.length ? (
          <DropColumn>
            {drops.map((drop) => (
              <DropCard key={drop.id} drop={drop} variant="row" showRooftop onRemove={() => remove.mutate(drop.id)} />
            ))}
          </DropColumn>
        ) : null}
        <div ref={sentinel} aria-hidden />
        {hub.isFetchingNextPage ? <DropSkeletons count={2} /> : null}
      </div>
    </FlockShell>
  );
}
