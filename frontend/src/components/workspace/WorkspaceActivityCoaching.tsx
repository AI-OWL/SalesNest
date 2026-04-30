'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

const DetailedNormalizedIncidentReport = dynamic(
  () => import('@/components/ui/detailed-normalized-incident-report'),
  { ssr: false, loading: () => <div className="h-[320px] animate-pulse rounded-lg bg-[color:var(--s3)]" aria-hidden /> },
);

export type ActivityRow = {
  id: string;
  dot: 'g' | 'b' | 'a' | 'n';
  title: string;
  subtitle: string;
  time: string;
};

export type CoachingRow = {
  id: string;
  dot: 'r' | 'a';
  name: string;
  subtitle: string;
  status: 'Inactive' | 'Dropping' | 'Not started';
};

const DOT: Record<ActivityRow['dot'] | CoachingRow['dot'], string> = {
  g: 'var(--g)',
  b: 'var(--blue)',
  a: 'var(--a)',
  n: 'var(--t3)',
  r: 'var(--r)',
};

const BADGE: Record<CoachingRow['status'], { bg: string; fg: string }> = {
  Inactive: { bg: 'var(--rt)', fg: 'var(--r)' },
  Dropping: { bg: 'var(--at)', fg: 'var(--a)' },
  'Not started': { bg: 'var(--at)', fg: 'var(--a)' },
};

const ACTIVITY_SECTION_CLASS =
  'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]';

export function WorkspaceRecentActivity({
  activity: _activity,
  fillHeight,
}: {
  /** Kept for API compatibility; activity list replaced by normalized engagement chart. */
  activity: ActivityRow[];
  /** When true, card stretches to match a sibling column (e.g. beside Company DNA). */
  fillHeight?: boolean;
}) {
  return (
    <section
      className={cn(ACTIVITY_SECTION_CLASS, fillHeight && 'h-full min-h-0')}
      aria-label="Activity"
    >
      <div className="border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-3">
        <h2 className="text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Activity</h2>
        <p className="mt-0.5 text-[11px] leading-snug text-[color:var(--t3)]">Engagement mix and response health</p>
      </div>
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2',
          fillHeight && 'flex min-h-0 flex-1 flex-col',
        )}
      >
        <div
          className={cn(
            'rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)]/80 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]',
            fillHeight && 'min-h-0 flex-1',
          )}
        >
          <DetailedNormalizedIncidentReport embedded showTitle={false} className={cn(fillHeight && 'min-h-0 flex-1')} />
        </div>
      </div>
    </section>
  );
}

export function WorkspaceCoachingFocus({ coaching }: { coaching: CoachingRow[] }) {
  const router = useRouter();
  const coach = coaching.slice(0, 3);

  return (
    <section
      className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      aria-label="Coaching focus"
    >
      <div className="border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Coaching</p>
        <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Needs attention</h2>
      </div>
      <div className="px-[18px] pb-2">
        {coach.length === 0 ? (
          <p className="py-4 text-[11px] text-[color:var(--t3)]">No coaching alerts.</p>
        ) : (
          coach.map((row, i) => {
            const last = i === coach.length - 1;
            const b = BADGE[row.status];
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => router.push(`/sessions?rep=${encodeURIComponent(row.id)}`)}
                className={`flex w-full items-center gap-[10px] border-[color:var(--line)] py-[9px] text-left transition-colors duration-150 hover:bg-[color:var(--s3)] ${
                  last ? '' : 'border-b'
                }`}
              >
                <span className="size-[5px] shrink-0 rounded-full" style={{ background: DOT[row.dot] }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-[color:var(--t1)]">{row.name}</span>
                  <span className="mt-px block text-[11px] text-[color:var(--t3)]">{row.subtitle}</span>
                </span>
                <span
                  className="shrink-0 rounded px-[7px] py-0.5 text-[11px] font-semibold"
                  style={{ background: b.bg, color: b.fg }}
                >
                  {row.status}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

/** Stacked recent activity + coaching (legacy single column). */
export function WorkspaceActivityCoaching({ activity, coaching }: { activity: ActivityRow[]; coaching: CoachingRow[] }) {
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <WorkspaceRecentActivity activity={activity} />
      <WorkspaceCoachingFocus coaching={coaching} />
    </div>
  );
}
