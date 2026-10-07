'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { createListing, listListings, type Listing } from '@/features/open-house/api';

export function OpenHouseHome() {
  const router = useRouter();
  const [listings, setListings] = useState<Listing[]>([]);
  const [address, setAddress] = useState('');
  const [mlsId, setMlsId] = useState('');
  const [feedSource, setFeedSource] = useState('');
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void listListings()
      .then((page) => setListings(page.listings))
      .catch(() => setListings([]));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await createListing({
        address: address.trim(),
        mls_id: mlsId.trim() || undefined,
        feed_source: feedSource.trim() || undefined,
        upcoming_open_house_at: when ? new Date(when).toISOString() : undefined,
      });
      router.push(`/open-house/${result.listing.id}/brief`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check this listing.');
      setPending(false);
    }
  }

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'gap-6')}>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Open house practice</p>
        <h1 className="mt-1 text-2xl font-semibold text-[color:var(--t1)]">Start from a real listing</h1>
        <p className="mt-2 max-w-2xl text-sm text-[color:var(--t2)]">
          Enter an address or MLS ID. Live practice starts only after the MLS feed confirms the listing is active
          and authorized for an open house.
        </p>
      </div>
      <form onSubmit={(event) => void submit(event)} className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-3 p-4')}>
        <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
          Address
          <input
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
            placeholder="123 Maple Street"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
          MLS ID
          <input
            value={mlsId}
            onChange={(event) => setMlsId(event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
          Feed source
          <input
            value={feedSource}
            onChange={(event) => setFeedSource(event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
            placeholder="brokerage MLS"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-[color:var(--t1)]">
          Upcoming open house
          <input
            type="datetime-local"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
          />
        </label>
        {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
        <button
          type="submit"
          disabled={pending}
          className="w-fit rounded-lg border border-[color:var(--blue)] bg-[color:var(--s2)] px-4 py-2 text-sm font-medium text-[color:var(--t1)] disabled:opacity-60"
        >
          {pending ? 'Checking the MLS…' : 'Verify listing'}
        </button>
      </form>
      <ul className="flex flex-col gap-2">
        {listings.map((listing) => (
          <li key={listing.id}>
            <Link
              href={`/open-house/${listing.id}/brief`}
              className={cn(ENTERPRISE_SURFACE_STATIC, 'block px-4 py-3 text-sm text-[color:var(--t1)]')}
            >
              <span className="font-medium">{listing.address}</span>
              <span className="mt-1 block capitalize text-[color:var(--t2)]">{listing.status.replace(/_/g, ' ')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
