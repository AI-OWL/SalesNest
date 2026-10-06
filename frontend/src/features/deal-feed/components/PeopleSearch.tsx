'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { searchPeople } from '@/features/deal-feed/api';
import { flockCopy } from '@/lib/wording/flock';

export function PeopleSearch() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(text.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [text]);

  const people = useQuery({
    queryKey: ['flock', 'people', query],
    queryFn: () => searchPeople(query),
    enabled: query.length > 0,
  });

  const matches = people.data?.teammates ?? [];

  return (
    <div>
      <label className="sr-only" htmlFor="flock-people-search">
        {flockCopy.searchLabel}
      </label>
      <input
        id="flock-people-search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={flockCopy.searchPlaceholder}
        className="w-full rounded-full border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-2.5 text-base text-[color:var(--t1)]"
        autoComplete="off"
      />
      {query.length > 0 && people.isError ? (
        <p className="mt-3 text-sm text-[color:var(--t1)]">{flockCopy.loadError}</p>
      ) : null}
      {query.length > 0 && !people.isLoading && matches.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--t2)]">{flockCopy.searchEmpty}</p>
      ) : null}
      {matches.length > 0 ? (
        <ul className="mt-3 flex flex-col">
          {matches.map((person) => (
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
      ) : null}
    </div>
  );
}
