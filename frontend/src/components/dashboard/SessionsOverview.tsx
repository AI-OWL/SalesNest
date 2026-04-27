'use client';

import { Lightbulb } from 'lucide-react';
import type { LivePulseEvent } from '@/features/hatch-admin/types/commandCenterTypes';
import { ProgramDashboardPanel } from '@/components/dashboard/ProgramDashboardPanel';
import { cn } from '@/lib/utils';

const HREF = '/sessions';
const ROWS = 3;

type Props = {
  sessionsThisWeek: number;
  totalEnrolled: number;
  inProgress: number;
  pulsePreview: LivePulseEvent[];
};

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  return (parts[0] ?? '?').slice(0, 2).toUpperCase();
}

function pulseMeta(ev: LivePulseEvent): { title: string; sub: string; right: string; tone?: 'muted' | 'accent' } {
  if (ev.type === 'simulation_completed') {
    return {
      title: ev.rep_name,
      sub: `${ev.time} · Simulation`,
      right: `${ev.score}%`,
      tone: 'accent',
    };
  }
  if (ev.type === 'rep_certified') {
    return { title: ev.name, sub: `${ev.time} · ${ev.track}`, right: 'Certified', tone: 'muted' };
  }
  return { title: ev.course_name, sub: ev.time, right: 'Course', tone: 'muted' };
}

/** Three activity rows (padded); KPI strip; pairs with leaderboard in two-column layout. */
export function SessionsOverview({ sessionsThisWeek, totalEnrolled, inProgress, pulsePreview }: Props) {
  const rows = pulsePreview.slice(0, ROWS);
  const slots = Array.from({ length: ROWS }, (_, i) => rows[i] ?? null);

  const footer = (
    <p className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/80" aria-hidden />
      <span>
        <span className="font-medium text-foreground">{sessionsThisWeek}</span> touches this week ·{' '}
        <span className="font-medium text-foreground">{inProgress}</span> in active paths · vault holds transcripts and
        debriefs.
      </span>
    </p>
  );

  return (
    <ProgramDashboardPanel href={HREF} eyebrow="Sessions" title="Latest signals" actionLabel="View all" footer={footer}>
      <div className="mb-3 grid grid-cols-3 gap-2">
        <MiniStat label="Week" value={sessionsThisWeek} accent="sky" />
        <MiniStat label="Active" value={inProgress} accent="slate" />
        <MiniStat label="Seats" value={totalEnrolled} accent="violet" />
      </div>

      <div className="grid flex-1 gap-3 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Feed</p>
          <ul className="divide-y divide-border/80 rounded-lg border border-border/70 bg-muted/10">
            {slots.map((ev, i) =>
              ev ? (
                <li
                  key={
                    ev.type === 'simulation_completed'
                      ? `sim-${ev.rep_name}-${i}`
                      : ev.type === 'rep_certified'
                        ? `cert-${ev.name}-${i}`
                        : `course-${ev.course_name}-${i}`
                  }
                  className="flex items-center gap-2.5 px-2.5 py-2 sm:gap-3 sm:px-3"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-[10px] font-semibold text-sky-800 dark:text-sky-100 sm:h-9 sm:w-9 sm:text-[11px]">
                    {ev.type === 'simulation_completed'
                      ? initialsFromName(ev.rep_name)
                      : ev.type === 'rep_certified'
                        ? initialsFromName(ev.name)
                        : 'AI'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground sm:text-sm">{pulseMeta(ev).title}</p>
                    <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">{pulseMeta(ev).sub}</p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 text-[10px] font-medium tabular-nums sm:text-xs',
                      pulseMeta(ev).tone === 'accent' ? 'text-sky-700 dark:text-sky-300' : 'text-muted-foreground',
                    )}
                  >
                    {pulseMeta(ev).right}
                  </span>
                </li>
              ) : (
                <li key={`pad-${i}`} className="flex items-center gap-2.5 px-2.5 py-2 sm:px-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-border bg-background/60 text-[10px] text-muted-foreground sm:h-9 sm:w-9">
                    …
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground sm:text-sm">Awaiting activity</p>
                    <p className="text-[10px] text-muted-foreground/90 sm:text-[11px]">Runs appear as your team practices</p>
                  </div>
                  <span className="text-xs text-muted-foreground">—</span>
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="hidden min-w-0 flex-col rounded-lg border border-border/70 bg-background/50 p-3 md:flex">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">At a glance</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Prioritize debriefs for the latest simulations and certifications — the feed on the left updates as events
            stream in.
          </p>
          <p className="mt-auto pt-3 text-[10px] font-medium text-foreground">Tip</p>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Block 15 minutes after big pitches so reps log sessions while context is fresh.
          </p>
        </div>
      </div>
    </ProgramDashboardPanel>
  );
}

function MiniStat({ label, value, accent }: { label: string; value: number; accent: 'sky' | 'slate' | 'violet' }) {
  const ring =
    accent === 'sky'
      ? 'border-sky-500/20 bg-sky-500/[0.07]'
      : accent === 'violet'
        ? 'border-violet-500/20 bg-violet-500/[0.06]'
        : 'border-border bg-muted/30';
  return (
    <div className={cn('rounded-md border px-2 py-2 text-center', ring)}>
      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground sm:text-base">{value}</p>
    </div>
  );
}
