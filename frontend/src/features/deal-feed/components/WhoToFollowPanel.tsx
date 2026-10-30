'use client';

import { useState } from 'react';
import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { suggestedPeople, trackUser, untrackUser, type SuggestedPerson } from '@/features/deal-feed/api';
import { PanelState, RailPanel } from '@/features/deal-feed/components/RailPanel';
import { avatarTone } from '@/components/ui/tweet-card';
import { floorInitials } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

const FEW = 3;
const MANY = 10;

/** X-style "Who to follow": teammates the viewer does not Track yet. A row stays after Tracking
 *  so the button can be undone; the list refreshes the next time the rail mounts. */
export function WhoToFollowPanel() {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [tracked, setTracked] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const people = useQuery({
    queryKey: ['flock', 'people', 'suggested', MANY],
    queryFn: () => suggestedPeople(MANY),
    staleTime: 60_000,
  });

  const track = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }): Promise<void> => {
      if (next) await trackUser(id);
      else await untrackUser(id);
    },
    onMutate: ({ id, next }) => {
      setError(null);
      setTracked((current) => ({ ...current, [id]: next }));
    },
    onError: (err: Error, { id, next }) => {
      setTracked((current) => ({ ...current, [id]: !next }));
      setError(err.message || flockCopy.trackFailed);
    },
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'tracked'] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'cred', id] });
    },
  });

  const all = people.data?.people ?? [];
  const rows = expanded ? all : all.slice(0, FEW);
  const loading = people.isLoading;

  return (
    <RailPanel title={flockCopy.whoToFollowTitle} busy={loading}>
      <PanelState
        loading={loading}
        failed={people.isError}
        empty={people.isSuccess && all.length === 0}
        emptyText={flockCopy.whoToFollowEmpty}
        emptyIcon={<UserPlus className="size-4" aria-hidden />}
        onRetry={() => void people.refetch()}
      />
      {rows.length ? (
        <ul>
          {rows.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              tracking={Boolean(tracked[person.id])}
              onToggle={() => track.mutate({ id: person.id, next: !tracked[person.id] })}
            />
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="px-4 pb-3 text-[13px] text-[color:var(--t2)]">
          {error}
        </p>
      ) : null}
      {all.length > FEW ? (
        <button
          type="button"
          className="block w-full border-t border-[color:var(--line)] px-4 py-3 text-left text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? flockCopy.news.showLess : flockCopy.news.showMore}
        </button>
      ) : null}
    </RailPanel>
  );
}

function PersonRow({
  person,
  tracking,
  onToggle,
}: {
  person: SuggestedPerson;
  tracking: boolean;
  onToggle: () => void;
}) {
  const href = `/flock/profile/${person.id}`;
  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[color:var(--s3)]">
      <Link
        href={href}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
          avatarTone(person.name),
        )}
        aria-hidden
        tabIndex={-1}
      >
        {floorInitials(person.name) || 'F'}
      </Link>
      <Link href={href} className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold leading-5 text-[color:var(--t1)] hover:underline">
          {person.name}
        </span>
        <span className="block truncate text-[13px] text-[color:var(--t3)]">
          {person.handle ? `@${person.handle}` : flockCopy.recentDrops(person.recent_drops)}
        </span>
      </Link>
      <button
        type="button"
        className={cn(
          'shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors',
          tracking
            ? 'border border-[color:var(--line2)] text-[color:var(--t1)] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500'
            : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
        )}
        aria-pressed={tracking}
        aria-label={tracking ? `${flockCopy.untrack}: ${person.name}` : flockCopy.track(person.name)}
        onClick={onToggle}
      >
        {tracking ? flockCopy.tracking : flockCopy.trackShort}
      </button>
    </li>
  );
}
