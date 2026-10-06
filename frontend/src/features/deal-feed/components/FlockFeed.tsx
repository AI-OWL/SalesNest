'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { flockCopy } from '@/lib/wording/flock';
import { listDrops, removeDrop, addReaction, removeReaction, type FeedView } from '@/features/deal-feed/api';
import { Composer } from '@/features/deal-feed/components/Composer';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { FlockAccount } from '@/features/deal-feed/components/FlockAccount';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { cn } from '@/lib/utils';

type FlockTab = FeedView | 'profile';

const VIEWS: { id: FlockTab; label: string }[] = [
  { id: 'floor', label: flockCopy.floorTab },
  { id: 'tracking', label: flockCopy.followingTab },
  { id: 'mine', label: flockCopy.mineTab },
  { id: 'reacted', label: flockCopy.reactedTab },
  { id: 'saved', label: flockCopy.savedTab },
  { id: 'profile', label: flockCopy.profileTab },
];

export function FlockFeed() {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const [view, setView] = useState<FlockTab>('floor');
  const feedView: FeedView = view === 'profile' ? 'floor' : view;
  const feed = useInfiniteQuery({
    queryKey: ['flock', 'drops', feedView],
    queryFn: ({ pageParam }) => listDrops(pageParam || undefined, undefined, feedView),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null && view !== 'profile',
    retry: 2,
    refetchOnMount: 'always',
  });
  const retried = useRef(false);
  useEffect(() => {
    retried.current = false;
  }, [view]);
  useEffect(() => {
    if (!feed.isError || retried.current) return;
    retried.current = true;
    void feed.refetch();
  }, [feed.isError, feed]);
  const react = useMutation({
    mutationFn: ({ id, kind, remove }: { id: string; kind: string; remove: boolean }) =>
      remove ? removeReaction(id, kind) : addReaction(id, kind),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeDrop(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
  });

  const first = feed.data?.pages[0];
  const drops = feed.data?.pages.flatMap((page) => page.drops) ?? [];
  const canWrite = first?.can_write ?? false;
  const empty =
    view === 'mine'
      ? flockCopy.emptyMine
      : view === 'reacted'
        ? flockCopy.emptyReacted
        : view === 'tracking'
          ? flockCopy.followingEmpty
          : view === 'saved'
            ? flockCopy.emptySaved
            : flockCopy.empty;

  return (
    <FlockShell>
      <div
        className="flex gap-1 overflow-x-auto border-b border-[color:var(--line)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label={flockCopy.title}
      >
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            className={cn(
              'shrink-0 border-b-2 px-3 py-3 text-sm font-medium sm:px-4 sm:text-base',
              view === item.id
                ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                : 'border-transparent text-[color:var(--t2)]',
            )}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {view === 'profile' ? <FlockAccount /> : null}

      {view !== 'profile' ? (
        <Composer canWrite={!first || (canWrite && !first.needs_rooftop)} writingOn={first?.writing_on} />
      ) : null}

      {view !== 'profile' && first?.needs_rooftop ? (
        <p className="text-sm text-[color:var(--t2)]">{flockCopy.needsRooftop}</p>
      ) : null}

      {view !== 'profile' && feed.isLoading ? <p className="text-base text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {view !== 'profile' && feed.isError && !feed.isFetching ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3">
          <p className="text-sm text-[color:var(--t2)]">
            {feed.error instanceof Error && feed.error.message ? feed.error.message : flockCopy.loadError}
          </p>
          <button type="button" className={flockButtonClass()} onClick={() => void feed.refetch()}>
            {flockCopy.retry}
          </button>
        </div>
      ) : null}
      {view !== 'profile' && !feed.isLoading && !feed.isError && drops.length === 0 && !first?.needs_rooftop ? (
        <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-6 py-16 text-center sm:px-10">
          <p className="mx-auto max-w-md text-base leading-relaxed text-[color:var(--t2)]">{empty}</p>
        </div>
      ) : null}

      {view !== 'profile' ? (
        <div className="flex flex-col gap-4">
          {drops.map((drop) => (
            <DropCard
              key={drop.id}
              drop={drop}
              showRooftop={Boolean(first?.cross_dealership)}
              onToggle={(kind) => react.mutate({ id: drop.id, kind, remove: drop.my_reactions.includes(kind) })}
              onRemove={() => remove.mutate(drop.id)}
            />
          ))}
        </div>
      ) : null}
      {view !== 'profile' && feed.hasNextPage ? (
        <button type="button" className={flockButtonClass()} onClick={() => void feed.fetchNextPage()}>
          {flockCopy.older}
        </button>
      ) : null}
    </FlockShell>
  );
}
