'use client';

import Link from 'next/link';
import type { LabModule, ModuleTrack } from '@/lib/types/lab';
import { cn } from '@/lib/utils';

const TRACK: { id: ModuleTrack; title: string; sub: string }[] = [
  { id: 'new_hire', title: 'New hire onboarding', sub: 'Ramp-focused modules assigned first in program.' },
  { id: 'experienced', title: 'Experienced reps', sub: 'Targeted skills, objections, and competitive plays.' },
  { id: 'custom', title: 'Custom / one-off', sub: 'Campaign, launch, or admin-led single modules.' },
];

export function LabTracksPanel({ modules }: { modules: LabModule[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {TRACK.map((t) => {
        const rows = modules.filter((m) => m.track === t.id);
        return (
          <section
            key={t.id}
            className="rounded-[13px] border p-4"
            style={{ background: 'var(--bg-1)', borderColor: 'var(--lab-bdr-1)' }}
          >
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">{t.title}</h3>
            <p className="mt-1 text-[12px] text-muted-foreground">{t.sub}</p>
            <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {rows.length} module{rows.length === 1 ? '' : 's'}
            </p>
            <ul className="mt-3 space-y-2">
              {rows.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/hatch/admin/course/modules/${m.id}`}
                    className={cn(
                      'flex min-h-11 items-center justify-between rounded-lg border border-border bg-card/60 px-3 py-2 text-sm font-medium transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                    )}
                  >
                    <span className="truncate">{m.title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{m.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
