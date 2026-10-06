'use client';

import { useState } from 'react';
import { expandIndustry, expandStore, type PulseItem } from '@/features/pulse/api';
import { pulseAge } from '@/features/pulse/model';
import { flockCopy } from '@/lib/wording/flock';

export function PulseCard({ item, kind }: { item: PulseItem; kind: 'market' | 'store' }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<PulseItem | null>(null);
  const shown = detail ?? item;

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (detail) return;
    try {
      const next = kind === 'market' ? await expandIndustry(item.id) : await expandStore(item.id);
      setDetail(next);
    } catch {
      setDetail(item);
    }
  }

  return (
    <article className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full border border-[color:var(--line)] px-2 py-0.5 text-xs text-[color:var(--t2)]">
          {shown.category_label}
        </span>
        <time className="shrink-0 text-xs text-[color:var(--t2)]" dateTime={shown.at}>
          {pulseAge(shown.at)}
        </time>
      </div>
      <p className="mt-2 text-sm font-semibold leading-snug text-[color:var(--t1)]">{shown.headline}</p>
      {open ? <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">{shown.summary}</p> : null}
      <div className="mt-3 flex items-center justify-between gap-3">
        {kind === 'market' && shown.source_url ? (
          <a
            href={shown.source_url}
            target="_blank"
            rel="noreferrer"
            className="truncate text-xs text-[color:var(--blue)]"
          >
            {shown.source_label}
          </a>
        ) : (
          <span className="text-xs text-[color:var(--t2)]">{flockCopy.pulseStoreData}</span>
        )}
        <button type="button" onClick={() => void toggle()} className="text-xs font-medium text-[color:var(--t1)]">
          {open ? flockCopy.pulseClose : flockCopy.pulseExpand}
        </button>
      </div>
    </article>
  );
}
