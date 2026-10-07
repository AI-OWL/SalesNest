'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';

type TeamPatterns = {
  audience: string;
  patterns: string[];
  people: unknown[] | null;
};

export function OwnerDeliveryPatterns() {
  const [lines, setLines] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api.get<TeamPatterns>('/api/delivery-coaching/team').then((res) => {
      if (cancelled || res.error || !res.data) return;
      if (res.data.audience !== 'owner' || res.data.people) return;
      setLines(res.data.patterns);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!lines || lines.length === 0) return null;

  return (
    <section
      aria-label="Delivery patterns across recent calls"
      className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3"
    >
      <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
        Across recent calls
      </p>
      <ul className="mt-2 space-y-1">
        {lines.map((line) => (
          <li key={line} className="text-sn-sm text-[color:var(--t1)]">
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}
