'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { searchDrops, searchPeople } from '@/features/deal-feed/api';
import { SEARCH_DEBOUNCE_MS, formatFloorTime, hashtagQuery, hubHref } from '@/features/deal-feed/model';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { flockCopy } from '@/lib/wording/flock';

/** One box for Drops (ranked by relevance on the server) and people. Both stay on the viewer's floors. */
export function PeopleSearch() {
  const [text, setText] = useState('');
  const query = useDebounce(text.trim(), SEARCH_DEBOUNCE_MS);
  const active = query.length > 0;

  const drops = useQuery({
    queryKey: ['flock', 'search', query],
    queryFn: () => searchDrops(query),
    enabled: active,
  });
  const people = useQuery({
    queryKey: ['flock', 'people', query],
    queryFn: () => searchPeople(query),
    enabled: active,
  });

  const dropMatches = drops.data?.drops ?? [];
  const peopleMatches = people.data?.teammates ?? [];
  const topic = hashtagQuery(query);

  return (
    <div>
      <label className="sr-only" htmlFor="flock-people-search">
        {flockCopy.searchLabel}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
        <input
          id="flock-people-search"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={flockCopy.searchPlaceholder}
          className="w-full rounded-full border border-[color:var(--line)] bg-[color:var(--s1)] py-2.5 pl-11 pr-4 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.05)] text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:ring-1 focus:ring-[color:var(--blue)]"
          autoComplete="off"
        />
      </div>
      {active ? (
        <div className="mt-2 flex max-h-[70vh] flex-col gap-4 overflow-y-auto rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] py-3 shadow-lg">
          {topic ? (
            <Link
              href={hubHref('hashtag', topic)}
              className="block rounded-xl px-3 py-3 text-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--s2)]"
            >
              {flockCopy.openTopic(topic)}
            </Link>
          ) : null}
          <section aria-busy={drops.isLoading}>
            <h3 className="px-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {flockCopy.searchDropsHeading}
            </h3>
            {drops.isLoading ? <p className="px-3 py-2 text-sm text-[color:var(--t2)]">{flockCopy.searching}</p> : null}
            {drops.isError ? <p className="px-3 py-2 text-sm text-[color:var(--t1)]">{flockCopy.loadError}</p> : null}
            {drops.isSuccess && dropMatches.length === 0 ? (
              <p className="px-3 py-2 text-sm text-[color:var(--t2)]">{flockCopy.searchDropsEmpty}</p>
            ) : null}
            <ul className="flex flex-col">
              {dropMatches.map((drop) => (
                <li key={drop.id}>
                  <Link href={`/flock/${drop.id}`} className="block rounded-xl px-3 py-3 hover:bg-[color:var(--s2)]">
                    <span className="block text-xs text-[color:var(--t3)]">
                      {drop.author_name} · {drop.dealership_name} · {formatFloorTime(drop.created_at)}
                    </span>
                    <span className="line-clamp-2 text-sm text-[color:var(--t1)]">{drop.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section aria-busy={people.isLoading}>
            <h3 className="px-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {flockCopy.searchPeopleHeading}
            </h3>
            {people.isLoading ? <p className="px-3 py-2 text-sm text-[color:var(--t2)]">{flockCopy.searching}</p> : null}
            {people.isError ? <p className="px-3 py-2 text-sm text-[color:var(--t1)]">{flockCopy.loadError}</p> : null}
            {people.isSuccess && peopleMatches.length === 0 ? (
              <p className="px-3 py-2 text-sm text-[color:var(--t2)]">{flockCopy.searchEmpty}</p>
            ) : null}
            <ul className="flex flex-col">
              {peopleMatches.map((person) => (
                <li key={person.id}>
                  <Link
                    href={`/flock/profile/${person.id}`}
                    className="block rounded-xl px-3 py-3 text-base font-medium text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
                  >
                    {person.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </div>
  );
}
