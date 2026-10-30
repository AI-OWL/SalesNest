'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Bookmark, ChevronDown, Feather, Flame, PenLine, User, type LucideIcon } from 'lucide-react';
import { useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { flockCopy } from '@/lib/wording/flock';
import { forYou, listDrops, removeDrop, type FeedView } from '@/features/deal-feed/api';
import { Composer } from '@/features/deal-feed/components/Composer';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { DropColumn, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { FlockAccount } from '@/features/deal-feed/components/FlockAccount';
import { FLOCK_COLUMN, FLOCK_TOP_BAR, FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { NewsList } from '@/features/deal-feed/components/NewsList';
import { useInfiniteSentinel } from '@/features/deal-feed/components/NewsPost';
import { TrackingStrip } from '@/features/deal-feed/components/TrackingStrip';
import { showsNewsFallback } from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { cn } from '@/lib/utils';

type FlockTab = FeedView | 'forYou' | 'news' | 'profile';

const PRIMARY_VIEWS: { id: FlockTab; label: string }[] = [
  { id: 'floor', label: flockCopy.floorTab },
  { id: 'forYou', label: flockCopy.forYouTab },
  { id: 'tracking', label: flockCopy.followingTab },
  { id: 'news', label: flockCopy.newsTab },
];

const MORE_VIEWS: { id: FlockTab; label: string; icon: LucideIcon }[] = [
  { id: 'mine', label: flockCopy.mineTab, icon: PenLine },
  { id: 'reacted', label: flockCopy.reactedTab, icon: Flame },
  { id: 'saved', label: flockCopy.savedTab, icon: Bookmark },
  { id: 'profile', label: flockCopy.profileTab, icon: User },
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
      <div className={FLOCK_COLUMN}>
        <header className={FLOCK_TOP_BAR}>
          <div className="flex items-baseline gap-2.5 px-5 pb-0.5 pt-4">
            <h1 className="!text-[20px] font-semibold !leading-7 tracking-[-0.01em] text-[color:var(--t1)]">{flockCopy.tab}</h1>
            <p className="truncate text-[13px] text-[color:var(--t3)]">{flockCopy.lede}</p>
          </div>
          <FeedTabs view={view} onChange={setView} />
        </header>

        {view === 'profile' ? (
          <div className="p-4">
            <FlockAccount />
          </div>
        ) : null}

        {dropsTab && first ? (
          <div className="hidden sm:block">
            <Composer canWrite={canWrite} dealers={first.dealers} needsAssignment={first.needs_assignment} />
          </div>
        ) : null}

        {view === 'tracking' ? <TrackingStrip /> : null}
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
          <div className="flex flex-col items-center px-8 py-16 text-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue)]">
              <Feather className="size-6" aria-hidden />
            </span>
            <p className="max-w-sm text-[15px] leading-relaxed text-[color:var(--t3)]">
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
      {canWrite ? (
        <Link
          href="/flock/compose"
          aria-label={flockCopy.dropCta}
          className="fixed bottom-6 right-5 z-30 flex size-14 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-lg shadow-[color:var(--bb)] transition-colors hover:bg-[color:var(--blue-h)] sm:hidden"
        >
          <Feather className="size-6" aria-hidden />
        </Link>
      ) : null}
    </FlockShell>
  );
}

function FeedTabs({ view, onChange }: { view: FlockTab; onChange: (view: FlockTab) => void }) {
  const moreActive = MORE_VIEWS.find((item) => item.id === view);
  return (
    <div className="flex" role="tablist" aria-label={flockCopy.title}>
      {PRIMARY_VIEWS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={view === item.id}
          className="flex min-w-0 flex-1 justify-center px-2 transition-colors hover:bg-[color:var(--s3)]"
          onClick={() => onChange(item.id)}
        >
          <TabLabel active={view === item.id}>{item.label}</TabLabel>
        </button>
      ))}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            role="tab"
            aria-selected={Boolean(moreActive)}
            className="flex min-w-0 flex-1 justify-center px-2 transition-colors hover:bg-[color:var(--s3)]"
          >
            <TabLabel active={Boolean(moreActive)}>
              <span className="inline-flex items-center gap-1">
                {moreActive?.label ?? flockCopy.moreTab}
                <ChevronDown className="size-4" aria-hidden />
              </span>
            </TabLabel>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-56 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-0 py-1 text-[color:var(--t1)] shadow-xl"
        >
          {MORE_VIEWS.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenuItem
                key={item.id}
                className={cn(
                  'cursor-pointer gap-3 rounded-none px-4 py-3 text-[15px] focus:bg-[color:var(--s3)]',
                  view === item.id ? 'font-bold' : 'font-medium',
                )}
                onSelect={() => onChange(item.id)}
              >
                <Icon className="size-[18px]" aria-hidden />
                {item.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function TabLabel({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'relative truncate whitespace-nowrap py-3.5 text-[14px] transition-colors',
        active ? 'font-semibold text-[color:var(--t1)]' : 'font-medium text-[color:var(--t3)] hover:text-[color:var(--t1)]',
      )}
    >
      {children}
      {active ? <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[color:var(--blue)]" aria-hidden /> : null}
    </span>
  );
}
