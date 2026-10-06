'use client';

import { formatFloorTime } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import type { LedgerEntry } from '@/features/deal-feed/api';

export function CredLedger({ total, entries }: { total: number; entries: LedgerEntry[] }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-[color:var(--t1)]">
        {total} {flockCopy.cred}
      </h2>
      <p className="text-sm text-[color:var(--t2)]">{flockCopy.ledger}</p>
      {entries.length === 0 ? (
        <p className="text-sm text-[color:var(--t2)]">{flockCopy.credEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-baseline justify-between gap-3 border-b border-[color:var(--line)] py-2 text-sm"
            >
              <span className="text-[color:var(--t1)]">{entry.reason}</span>
              <span className="shrink-0 text-[color:var(--t2)]">
                {entry.delta > 0 ? `+${entry.delta}` : entry.delta} · {formatFloorTime(entry.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
