'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { flockCopy } from '@/lib/wording/flock';
import { forYou, listDrops, removeDrop, type FeedView } from '@/features/deal-feed/api';
import { Composer } from '@/features/deal-feed/components/Composer';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { DropColumn, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { FlockAccount } from '@/features/deal-feed/components/FlockAccount';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { NewsList } from '@/features/deal-feed/components/NewsList';
import { useInfiniteSentinel } from '@/features/deal-feed/components/NewsPost';
import { showsNewsFallback } from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { cn } from '@/lib/utils';

type FlockTab = FeedView | 'forYou' | 'news' | 'profile';

const VIEWS: { id: FlockTab; label: string }[] = [
  { id: 'floor', label: flockCopy.floorTab },
  { id: 'forYou', label: flockCopy.forYouTab },
  { id: 'news', label: flockCopy.newsTab },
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
  const dropsTab = view !== 'profile' && view !== 'news';
  const feedView: FeedView = view === 'profile' || view === 'forYou' || view === 'news' ? 'floor' : view;
  const feed = useInfiniteQuery({
    queryKey: ['flock', 'drops', view === 'forYou' ? 'forYou' : feedView],
    // For you is one ranked page; the server returns no cursor for it.
    queryFn: ({ pageParam }) => (view === 'forYou' ? forYou() : listDrops(pageParam || undefined, undefined, feedView)),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null && dropsTab,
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
  const sentinel = useInfiniteSentinel(() => {
    if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
  }, dropsTab && Boolean(feed.hasNextPage));
  const remove = useMutation({
    mutationFn: (id: string) => removeDrop(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
  });

  const first = feed.data?.pages[0];
  const drops = feed.data?.pages.flatMap((page) => page.drops) ?? [];
  const canWrite = first?.can_write ?? false;
  const newsFallback = showsNewsFallback(view, {
    loading: feed.isLoading,
    failed: feed.isError,
    drops: drops.length,
    unassigned: Boolean(first?.needs_assignment),
  });
  const empty =
    view === 'mine'
      ? flockCopy.emptyMine
      : view === 'reacted'
        ? flockCopy.emptyReacted
        : view === 'tracking'
          ? flockCopy.followingEmpty
          : view === 'saved'
            ? flockCopy.emptySaved
            : view === 'forYou'
              ? flockCopy.forYouEmpty
              : flockCopy.empty;

  return (
    <FlockShell>
      <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)]">
        <FeedTabs view={view} onChange={setView} />

        {view === 'profile' ? (
          <div className="p-4">
            <FlockAccount />
          </div>
        ) : null}

        {dropsTab && first ? (
          <Composer canWrite={canWrite} dealers={first.dealers} needsAssignment={first.needs_assignment} />
        ) : null}

        {dropsTab && feed.isLoading ? <DropSkeletons /> : null}
        {dropsTab && feed.isError && !feed.isFetching ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-4 py-4">
            <p className="text-sm text-[color:var(--t2)]">
              {feed.error instanceof Error && feed.error.message ? feed.error.message : flockCopy.loadError}
            </p>
            <button type="button" className={flockButtonClass()} onClick={() => void feed.refetch()}>
              {flockCopy.retry}
            </button>
          </div>
        ) : null}
        {view === 'news' ? <NewsList lens="all" /> : null}
        {newsFallback ? (
          <NewsList
            lens="all"
            header={
              <p className="border-b border-[color:var(--line)] px-4 py-3 text-[15px] font-semibold text-[color:var(--t1)]">
                {flockCopy.news.fallbackTitle}
              </p>
            }
            emptyText={empty}
          />
        ) : null}
        {dropsTab && !newsFallback && !feed.isLoading && !feed.isError && drops.length === 0 ? (
          <div className="px-6 py-16 text-center sm:px-10">
            <p className="mx-auto max-w-md text-base leading-relaxed text-[color:var(--t2)]">
              {first?.needs_assignment ? flockCopy.notAssignedFeed : empty}
            </p>
          </div>
        ) : null}

        {dropsTab ? (
          <DropColumn>
            {drops.map((drop) => (
              <DropCard
                key={drop.id}
                drop={drop}
                variant="row"
                showRooftop={Boolean(first?.cross_dealership)}
                onRemove={() => remove.mutate(drop.id)}
              />
            ))}
          </DropColumn>
        ) : null}
        {dropsTab ? <div ref={sentinel} aria-hidden /> : null}
        {dropsTab && feed.isFetchingNextPage ? <DropSkeletons count={2} /> : null}
      </div>
    </FlockShell>
  );
}

function FeedTabs({ view, onChange }: { view: FlockTab; onChange: (view: FlockTab) => void }) {
  return (
    <div
      className="sticky top-0 z-20 flex overflow-x-auto rounded-t-2xl border-b border-[color:var(--line)] bg-[color-mix(in_srgb,var(--s1)_88%,transparent)] backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label={flockCopy.title}
    >
      {VIEWS.map((item) => {
        const active = view === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className="flex min-w-[5.5rem] flex-1 justify-center px-3 transition-colors hover:bg-[color:var(--s3)]"
            onClick={() => onChange(item.id)}
          >
            <span
              className={cn(
                'relative whitespace-nowrap py-4 text-[15px]',
                active ? 'font-bold text-[color:var(--t1)]' : 'font-medium text-[color:var(--t3)]',
              )}
            >
              {item.label}
              {active ? <span className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-[color:var(--blue)]" aria-hidden /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
