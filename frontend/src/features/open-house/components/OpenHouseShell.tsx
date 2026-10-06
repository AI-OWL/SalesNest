'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { getListing, verifyListing, type Listing } from '@/features/open-house/api';
import { StatusBanner } from '@/features/open-house/components/StatusBanner';

const LINKS = [
  { href: 'brief', label: 'Brief' },
  { href: 'practice', label: 'Practice' },
  { href: 'results', label: 'Results' },
  { href: 'visitor-notes', label: 'Visitor notes' },
];

export function OpenHouseShell({ listingId, children }: { listingId: string; children: ReactNode }) {
  const pathname = usePathname();
  const [listing, setListing] = useState<Listing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      setListing(await getListing(listingId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this listing.');
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load, pathname]);

  async function recheck() {
    setChecking(true);
    try {
      const result = await verifyListing(listingId);
      setListing(result.listing);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The MLS check did not finish.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Open house practice</p>
            <h1 className="mt-1 text-2xl font-semibold text-[color:var(--t1)]">
              {listing?.address || 'Listing'}
            </h1>
          </div>
          <Link href="/open-house" className="text-sm text-[color:var(--t2)] underline-offset-2 hover:underline">
            All listings
          </Link>
        </div>
        <StatusBanner listing={listing} checking={checking} onRecheck={() => void recheck()} />
        {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
        <nav className="flex flex-wrap gap-2" aria-label="Open house sections">
          {LINKS.map((link) => {
            const href = `/open-house/${listingId}/${link.href}`;
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={link.href}
                href={href}
                className={cn(
                  'rounded-lg border px-3 py-2 text-sm font-medium',
                  active
                    ? 'border-[color:var(--blue)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                    : 'border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </div>
  );
}
