'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import {
  buildManagerBrief,
  type BriefPerson,
  type QueuePriority,
  type SnapshotStat,
  type TrafficTile,
  type TrafficTone,
} from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';

const TONE: Record<TrafficTone, { text: string; bar: string; chip: string; dot: string }> = {
  green: {
    text: 'text-emerald-500',
    bar: 'bg-emerald-500',
    chip: 'bg-emerald-500/12 text-emerald-500',
    dot: 'bg-emerald-500',
  },
  yellow: {
    text: 'text-amber-500',
    bar: 'bg-amber-500',
    chip: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  red: {
    text: 'text-red-500',
    bar: 'bg-red-500',
    chip: 'bg-red-500/12 text-red-500',
    dot: 'bg-red-500',
  },
  neutral: {
    text: 'text-[color:var(--t2)]',
    bar: 'bg-[color:var(--line)]',
    chip: 'bg-[color:var(--s2)] text-[color:var(--t2)]',
    dot: 'bg-[color:var(--t3)]',
  },
};

const PRIORITY: Record<QueuePriority, { label: string; className: string }> = {
  talk: { label: 'Talk today', className: 'bg-red-500/12 text-red-500' },
  unblock: { label: 'Unblock', className: 'bg-amber-500/12 text-amber-600 dark:text-amber-400' },
  practice: { label: 'Assign practice', className: 'bg-[color:var(--bt)] text-[color:var(--blue)]' },
};

const STAGES = ['Watch', 'Know', 'Practice', 'Certified', 'Live'] as const;

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  onOpenRep: (userId: string) => void;
  onAssignWeakSkill?: (skillName: string) => void;
};

function PeopleList({
  title,
  people,
  empty,
  onOpenRep,
}: {
  title: string;
  people: BriefPerson[];
  empty: string;
  onOpenRep: (userId: string) => void;
}) {
  if (people.length === 0) {
    return <p className="px-1 py-2 text-[14px] text-[color:var(--t2)]">{empty}</p>;
  }
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-[color:var(--t3)]">{title}</p>
      <ul className="divide-y divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)]">
        {people.map((p) => (
          <li key={`${p.userId}-${p.why}`}>
            <button
              type="button"
              onClick={() => onOpenRep(p.userId)}
              className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[color:var(--s2)]"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-[color:var(--t1)]">{p.name}</span>
                <span className="mt-0.5 block truncate text-[13px] text-[color:var(--t2)]">{p.why}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-[color:var(--blue)]">
                Open
                <ArrowRight className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ManagerStandupView({ reps, heatmap, onOpenRep, onAssignWeakSkill }: Props) {
  const brief = useMemo(() => buildManagerBrief(reps, heatmap), [reps, heatmap]);
  const [openTile, setOpenTile] = useState<TrafficTile['id'] | null>(
    brief.tiles.find((t) => t.tone === 'red')?.id ?? 'at_risk',
  );
  const [openSnap, setOpenSnap] = useState<string | null>(null);

  const activeTile = brief.tiles.find((t) => t.id === openTile) ?? null;
  const activeSnap: SnapshotStat | null =
    brief.snapshot.find((s) => s.id === openSnap) ?? null;

  return (
    <div className="mt-8 space-y-10">
      <section>
        <div className="mb-5 max-w-[62ch]">
          <h2 className="text-[22px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
            {brief.headline}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
            Green is fine. Red is a person. Click a number, then open the name.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {brief.tiles.map((tile, i) => {
            const tone = TONE[tile.tone];
            const selected = openTile === tile.id;
            return (
              <motion.button
                key={tile.id}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03, duration: 0.24 }}
                onClick={() => {
                  setOpenSnap(null);
                  setOpenTile(selected ? null : tile.id);
                }}
                className={cn(
                  ENTERPRISE_SURFACE_STATIC,
                  'relative overflow-hidden p-5 text-left transition-shadow',
                  selected && 'ring-2 ring-[color:var(--blue)]/35',
                )}
              >
                <span className={cn('absolute inset-y-0 left-0 w-1', tone.bar)} />
                <span className="text-[13px] font-medium text-[color:var(--t2)]">{tile.label}</span>
                <span className={cn('mt-2 block text-[2.15rem] font-bold leading-none tabular-nums tracking-[-0.05em]', tone.text)}>
                  {tile.value}
                </span>
                <span className="mt-3 block text-[12px] leading-snug text-[color:var(--t3)]">
                  {tile.hint}
                </span>
              </motion.button>
            );
          })}
        </div>

        {activeTile ? (
          <div className="mt-4">
            <PeopleList
              title={`${activeTile.actionHint} · ${activeTile.people.length}`}
              people={activeTile.people}
              empty={
                activeTile.tone === 'green'
                  ? 'Nothing to do here.'
                  : 'No names for this number yet.'
              }
              onOpenRep={onOpenRep}
            />
          </div>
        ) : null}
      </section>

      <section>
        <h3 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          Also watch
        </h3>
        <p className="mt-1 text-[13px] text-[color:var(--t2)]">
          Extra signals. Same rule — click a number for names.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {brief.snapshot.map((stat) => {
            const tone = TONE[stat.tone];
            const selected = openSnap === stat.id;
            return (
              <button
                key={stat.id}
                type="button"
                onClick={() => {
                  setOpenTile(null);
                  setOpenSnap(selected ? null : stat.id);
                }}
                className={cn(
                  ENTERPRISE_SURFACE_STATIC,
                  'px-5 py-4 text-left',
                  selected && 'ring-2 ring-[color:var(--blue)]/35',
                )}
              >
                <span className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
                  <span className={cn('size-1.5 rounded-full', tone.dot)} />
                  {stat.label}
                </span>
                <span className={cn('mt-2 block text-[1.75rem] font-bold tabular-nums tracking-[-0.04em]', tone.text)}>
                  {stat.value}
                </span>
                <span className="mt-1 block text-[12px] text-[color:var(--t3)]">{stat.hint}</span>
              </button>
            );
          })}
        </div>
        {activeSnap ? (
          <div className="mt-4">
            <PeopleList
              title={activeSnap.label}
              people={activeSnap.people}
              empty="Nobody in this list."
              onOpenRep={onOpenRep}
            />
          </div>
        ) : null}
      </section>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <div className="px-6 py-5 sm:px-7">
          <h3 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
            Talk to these people today
          </h3>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            One action each. If this list is empty, skip standup.
          </p>
        </div>
        {brief.morningQueue.length === 0 ? (
          <div className="flex items-center gap-3 border-t border-[color:var(--line2)] px-6 py-10 text-[15px] text-emerald-500 sm:px-7">
            <CheckCircle2 className="size-5" />
            Nobody needs you this morning.
          </div>
        ) : (
          <ul className="border-t border-[color:var(--line2)]">
            {brief.morningQueue.map((row) => {
              const chip = PRIORITY[row.priority];
              return (
                <li key={row.userId} className="border-b border-[color:var(--line2)] last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onOpenRep(row.userId)}
                    className="flex w-full flex-col gap-3 px-6 py-5 text-left hover:bg-[color:var(--s2)] sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-7"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[color:var(--t1)]">{row.name}</span>
                        <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', chip.className)}>
                          {chip.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-[color:var(--t2)]">{row.why}</p>
                      <p className="mt-1 text-[14px] font-medium text-[color:var(--t1)]">{row.action}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-[color:var(--blue)]">
                      Open page
                      <ArrowRight className="size-3.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-7')}>
          <h3 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
            Where calls are weak
          </h3>
          <p className="mt-2 max-w-[48ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            {brief.skillLeak?.sentence ??
              'Not enough scored practice yet. Run a few mocks this week.'}
          </p>
          {brief.skillLeak ? (
            <div className="mt-6 space-y-5">
              {[
                { ...brief.skillLeak.strongest, label: 'Strong' },
                { ...brief.skillLeak.ok, label: 'Okay' },
                { ...brief.skillLeak.weakest, label: 'Fix first' },
              ].map((bar) => (
                <div key={`${bar.label}-${bar.name}`}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <span className="text-[14px] text-[color:var(--t1)]">
                      <span className="text-[color:var(--t3)]">{bar.label}</span>
                      <span className="mx-2 text-[color:var(--line)]">·</span>
                      {bar.name}
                    </span>
                    <span className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                      {bar.score}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, Math.min(100, bar.score))}%` }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                      className={cn(
                        'h-full rounded-full',
                        bar.label === 'Fix first'
                          ? 'bg-red-500'
                          : bar.label === 'Okay'
                            ? 'bg-amber-400'
                            : 'bg-emerald-500',
                      )}
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => onAssignWeakSkill?.(brief.skillLeak!.weakest.name)}
                className="mt-1 inline-flex h-11 items-center rounded-xl bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white hover:opacity-90"
              >
                Assign {brief.skillLeak.weakest.name} drill
              </button>
            </div>
          ) : null}
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
          <div className="px-6 py-5 sm:px-7">
            <h3 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
              New hires
            </h3>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">
              Watch → Know → Practice → Certified → Live
            </p>
          </div>
          {brief.ramp.length === 0 ? (
            <p className="border-t border-[color:var(--line2)] px-6 py-10 text-[14px] text-[color:var(--t2)] sm:px-7">
              No new hires in the last 45 days.
            </p>
          ) : (
            <ul className="border-t border-[color:var(--line2)]">
              {brief.ramp.map((row) => {
                const idx = STAGES.indexOf(row.stage);
                return (
                  <li key={row.userId} className="border-b border-[color:var(--line2)] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onOpenRep(row.userId)}
                      className="flex w-full flex-col gap-3 px-6 py-4 text-left hover:bg-[color:var(--s2)] sm:px-7"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-[color:var(--t1)]">{row.name}</span>
                        <span className="text-[13px] tabular-nums text-[color:var(--t3)]">Day {row.day}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {STAGES.map((stage, i) => (
                          <span
                            key={stage}
                            className={cn(
                              'h-1.5 flex-1 rounded-full',
                              i <= idx ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--s2)]',
                            )}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] text-[color:var(--t2)]">{row.stage}</span>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                            row.onPlan ? TONE.green.chip : TONE.red.chip,
                          )}
                        >
                          {row.onPlan ? 'On plan' : 'Behind'}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-7')}>
        <h3 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          Courses falling behind
        </h3>
        <p className="mt-1 text-[13px] text-[color:var(--t2)]">
          Click a name to coach. Do not wait on completion %.
        </p>
        {brief.lackingCourses.length === 0 ? (
          <p className="mt-6 text-[14px] text-emerald-500">Nobody is behind on a course.</p>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {brief.lackingCourses.map((c) => (
              <li
                key={c.moduleTitle}
                className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold text-[color:var(--t1)]">{c.moduleTitle}</p>
                  <p className="shrink-0 text-[13px] tabular-nums text-[color:var(--t3)]">
                    {c.behindCount} behind
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.people.map((p) => (
                    <button
                      key={p.userId}
                      type="button"
                      onClick={() => onOpenRep(p.userId)}
                      className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1 text-[12px] font-medium text-[color:var(--t1)] hover:border-[color:var(--blue)] hover:text-[color:var(--blue)]"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
