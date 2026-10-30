'use client';

import Link from 'next/link';
import { Building2, Globe } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { listFollows, trackedPeople } from '@/features/deal-feed/api';
import { avatarTone } from '@/components/ui/tweet-card';
import { floorInitials, hubHref } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

const CHIP =
  'flex shrink-0 items-center gap-2 rounded-full border border-[color:var(--line)] py-1 pl-1 pr-3 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]';

/** Top of the Following tab: everyone and everything the viewer Tracks, so the tab is never a mystery
 *  even when those people have not posted yet. */
export function TrackingStrip() {
  const people = useQuery({
    queryKey: ['flock', 'tracked', 'people'],
    queryFn: trackedPeople,
    refetchOnMount: 'always',
  });
  const follows = useQuery({
    queryKey: ['flock', 'tracked', 'entities'],
    queryFn: listFollows,
    refetchOnMount: 'always',
  });

  const persons = people.data?.teammates ?? [];
  const entities = (follows.data?.follows ?? []).filter(
    (follow): follow is typeof follow & { entity_type: 'company' | 'domain' } => follow.entity_type !== 'user',
  );
  const total = persons.length + entities.length;
  if (total === 0) return null;

  return (
    <section className="border-b border-[color:var(--line)] px-4 py-3" aria-label={flockCopy.trackingCount(total)}>
      <h2 className="mb-2 text-[13px] font-semibold text-[color:var(--t3)]">{flockCopy.trackingCount(total)}</h2>
      <ul className="sn-v3-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {persons.map((person) => (
          <li key={person.id}>
            <Link href={`/flock/profile/${person.id}`} className={CHIP}>
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-[11px] font-semibold',
                  avatarTone(person.name),
                )}
                aria-hidden
              >
                {floorInitials(person.name) || 'F'}
              </span>
              <span className="max-w-[10rem] truncate">{person.name}</span>
            </Link>
          </li>
        ))}
        {entities.map((follow) => (
          <li key={`${follow.entity_type}:${follow.entity_id}`}>
            <Link href={hubHref(follow.entity_type, follow.entity_id)} className={CHIP}>
              <span className="flex size-7 items-center justify-center rounded-full bg-[color:var(--s3)] text-[color:var(--t2)]" aria-hidden>
                {follow.entity_type === 'company' ? <Building2 className="size-3.5" /> : <Globe className="size-3.5" />}
              </span>
              <span className="max-w-[10rem] truncate capitalize">{follow.entity_id}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
