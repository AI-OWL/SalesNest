'use client';

import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  credFor,
  listUserShares,
  removeDrop,
  trackUser,
  untrackUser,
  userProfile,
  type CredView,
} from '@/features/deal-feed/api';
import { CredLedger } from '@/features/deal-feed/components/CredLedger';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { DROP_COLUMN_FRAME, DropColumn, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { useInfiniteSentinel } from '@/features/deal-feed/components/NewsPost';
import { floorInitials, floorName } from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

type ProfileTab = 'drops' | 'shared' | 'cred';

export function FlockProfile({ userId }: { userId: string }) {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ProfileTab>('drops');
  const cred = useQuery({
    queryKey: ['flock', 'cred', userId],
    queryFn: () => credFor(userId),
    enabled: role != null,
  });
  const drops = useInfiniteQuery({
    queryKey: ['flock', 'drops', 'author', userId],
    queryFn: ({ pageParam }) => userProfile(userId, pageParam || undefined),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null,
  });
  const shares = useQuery({
    queryKey: ['flock', 'shares', userId],
    queryFn: () => listUserShares(userId),
    enabled: role != null && tab === 'shared',
  });
  const handle = drops.data?.pages[0]?.handle;
  const profileDrops = drops.data?.pages.flatMap((page) => page.drops) ?? [];
  const [error, setError] = useState<string | null>(null);
  const sentinel = useInfiniteSentinel(() => {
    if (drops.hasNextPage && !drops.isFetchingNextPage) void drops.fetchNextPage();
  }, tab === 'drops' && Boolean(drops.hasNextPage));

  const remove = useMutation({
    mutationFn: (id: string) => removeDrop(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
    onError: (err: Error) => setError(err.message),
  });
  const credKey = ['flock', 'cred', userId];
  const track = useMutation({
    mutationFn: async (next: boolean): Promise<void> => {
      if (next) await trackUser(userId);
      else await untrackUser(userId);
    },
    onMutate: async (next: boolean) => {
      setError(null);
      await queryClient.cancelQueries({ queryKey: credKey });
      const previous = queryClient.getQueryData<CredView>(credKey);
      if (previous) queryClient.setQueryData<CredView>(credKey, { ...previous, tracking: next });
      return { previous };
    },
    onError: (err: Error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(credKey, context.previous);
      setError(err.message || flockCopy.trackFailed);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: credKey }),
  });

  const name = cred.data?.name ?? '';
  return (
    <FlockShell>
      <div className={cn(DROP_COLUMN_FRAME, 'overflow-visible')}>
        <header className="flex items-start gap-4 border-b border-[color:var(--line)] px-4 py-4">
          {cred.isLoading ? (
            <div className="flex flex-1 animate-pulse items-center gap-4" aria-busy>
              <span className="sr-only">{flockCopy.loading}</span>
              <div className="size-16 shrink-0 rounded-full bg-[color:var(--s4)]" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-4 w-40 rounded-full bg-[color:var(--s4)]" />
                <div className="h-3 w-24 rounded-full bg-[color:var(--s4)]" />
              </div>
            </div>
          ) : null}
          {cred.isError ? (
            <p className="flex-1 text-[15px] text-[color:var(--t2)]">
              {flockCopy.loadError}{' '}
              <button type="button" className="font-medium text-[color:var(--blue)]" onClick={() => void cred.refetch()}>
                {flockCopy.retry}
              </button>
            </p>
          ) : null}
          {cred.data ? (
            <>
              <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-xl font-bold text-[color:var(--t1)]">
                {floorInitials(name) || 'F'}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-xl font-extrabold text-[color:var(--t1)]">{name}</h1>
                {handle ? <p className="truncate text-[15px] text-[color:var(--t3)]">@{handle}</p> : null}
                <p className="mt-2 text-[15px] text-[color:var(--t3)]">
                  <span className="font-bold text-[color:var(--t1)]">{cred.data.total}</span> {flockCopy.cred}
                </p>
              </div>
              {cred.data.can_track ? (
                <button
                  type="button"
                  className={flockButtonClass(cred.data.tracking)}
                  aria-pressed={cred.data.tracking}
                  disabled={track.isPending}
                  onClick={() => track.mutate(!cred.data?.tracking)}
                >
                  {cred.data.tracking ? flockCopy.tracking : flockCopy.track(floorName(name))}
                </button>
              ) : null}
            </>
          ) : null}
        </header>

        <nav className="flex border-b border-[color:var(--line)]" role="tablist" aria-label={name || flockCopy.drops}>
          {(
            [
              ['drops', flockCopy.drops],
              ['shared', flockCopy.sharedHeading],
              ['cred', flockCopy.cred],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className="flex flex-1 justify-center transition-colors hover:bg-[color:var(--s3)]"
              onClick={() => setTab(id)}
            >
              <span
                className={cn(
                  'relative py-4 text-[15px]',
                  tab === id ? 'font-bold text-[color:var(--t1)]' : 'font-medium text-[color:var(--t3)]',
                )}
              >
                {label}
                {tab === id ? <span className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-[color:var(--blue)]" aria-hidden /> : null}
              </span>
            </button>
          ))}
        </nav>

        {error ? (
          <p role="alert" className="px-4 py-3 text-sm text-[color:var(--t1)]">
            {error}
          </p>
        ) : null}

        {tab === 'drops' ? (
          <>
            {drops.isLoading ? <DropSkeletons /> : null}
            {drops.isError ? (
              <ListError onRetry={() => void drops.refetch()} />
            ) : null}
            {drops.isSuccess && profileDrops.length === 0 ? <Empty text={flockCopy.profileEmpty} /> : null}
            {profileDrops.length ? (
              <DropColumn>
                {profileDrops.map((drop) => (
                  <DropCard key={drop.id} drop={drop} variant="row" onRemove={() => remove.mutate(drop.id)} />
                ))}
              </DropColumn>
            ) : null}
            <div ref={sentinel} aria-hidden />
            {drops.isFetchingNextPage ? <DropSkeletons count={2} /> : null}
          </>
        ) : null}

        {tab === 'shared' ? (
          <>
            {shares.isLoading ? <DropSkeletons /> : null}
            {shares.isError ? <ListError onRetry={() => void shares.refetch()} /> : null}
            {shares.data && shares.data.items.length === 0 ? <Empty text={flockCopy.sharedEmpty} /> : null}
            <DropColumn>
              {(shares.data?.items ?? []).map(({ share, drop }) => (
                <div key={`${share.post_id}-${share.sharer_id}`}>
                  {share.quote_comment ? (
                    <p className="whitespace-pre-wrap px-4 pt-3 text-[15px] leading-5 text-[color:var(--t1)]">
                      {share.quote_comment}
                    </p>
                  ) : null}
                  <DropCard drop={drop} variant="row" />
                </div>
              ))}
            </DropColumn>
          </>
        ) : null}

        {tab === 'cred' ? (
          <div className="px-4 py-4">
            {cred.data ? <CredLedger total={cred.data.total} entries={cred.data.entries} /> : <DropSkeletons count={1} />}
          </div>
        ) : null}
      </div>
    </FlockShell>
  );
}

function ListError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
      <p className="text-sm text-[color:var(--t2)]">{flockCopy.loadError}</p>
      <button type="button" className={flockButtonClass()} onClick={onRetry}>
        {flockCopy.retry}
      </button>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-6 py-12 text-center text-[15px] text-[color:var(--t2)]">{text}</p>;
}
