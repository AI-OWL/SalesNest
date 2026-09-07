'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  Gauge,
  GraduationCap,
  Repeat,
  Target,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import {
  A_BODY,
  A_FOCUS,
  A_ITEM,
  A_META,
  A_STAGGER,
  AllClearNote,
  AnalyticsCard,
  CardHeading,
  CountPill,
  IconWell,
  ListPanel,
  ProgressBar,
  ToneChip,
  ViewMotion,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import {
  buildManagerBrief,
  type BriefPerson,
  type QueuePriority,
  type SnapshotStat,
  type TrafficTile,
} from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';

const TILE_META: Record<TrafficTile['id'], { icon: LucideIcon; shell: string }> = {
  ready: { icon: GraduationCap, shell: WORKSPACE_KPI_ICON_SHELL.emerald },
  at_risk: { icon: AlertTriangle, shell: WORKSPACE_KPI_ICON_SHELL.orange },
  live_score: { icon: Gauge, shell: WORKSPACE_KPI_ICON_SHELL.sky },
  ramp: { icon: UserPlus, shell: WORKSPACE_KPI_ICON_SHELL.violet },
  coaching: { icon: Target, shell: WORKSPACE_KPI_ICON_SHELL.amber },
};

const SNAP_META: Record<string, { icon: LucideIcon; shell: string }> = {
  practiced: { icon: Activity, shell: WORKSPACE_KPI_ICON_SHELL.sky },
  idle_certified: { icon: Clock, shell: WORKSPACE_KPI_ICON_SHELL.amber },
  drills: { icon: BookOpen, shell: WORKSPACE_KPI_ICON_SHELL.orange },
  repeat: { icon: Repeat, shell: WORKSPACE_KPI_ICON_SHELL.violet },
};

const PRIORITY: Record<QueuePriority, { label: string; tone: AnalyticsTone; bar: string }> = {
  talk: { label: 'Talk today', tone: 'red', bar: 'var(--r)' },
  unblock: { label: 'Unblock', tone: 'amber', bar: 'var(--a)' },
  practice: { label: 'Assign practice', tone: 'info', bar: 'var(--blue)' },
};

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  onOpenRep: (userId: string) => void;
  onAssignWeakSkill?: (skillName: string) => void;
};

function ReadinessKpiCards({
  tiles,
  activeId,
  onSelect,
}: {
  tiles: TrafficTile[];
  activeId: TrafficTile['id'] | null;
  onSelect: (id: TrafficTile['id']) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
      {tiles.map((tile, i) => {
        const meta = TILE_META[tile.id];
        return (
          <WorkspaceKpiStatisticCard
            key={tile.id}
            title={tile.label}
            valueDisplay={tile.value}
            priorDisplay={tile.hint}
            motionDelayMs={i * 55}
            headerIcon={meta.icon}
            headerIconShellClassName={meta.shell}
            selected={activeId === tile.id}
            onClick={() => onSelect(tile.id)}
            ariaLabel={`${tile.label}: ${tile.value}. ${tile.actionHint}`}
          />
        );
      })}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/** Names behind the selected metric, kept directly under the row that opened it. */
function DrilldownPanel({
  title,
  description,
  people,
  empty,
  onOpenRep,
}: {
  title: string;
  description: string;
  people: BriefPerson[];
  empty: string;
  onOpenRep: (userId: string) => void;
}) {
  return (
    <ListPanel
      icon={Activity}
      iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
      title={title}
      description={description}
      count={people.length}
      className="mt-3"
    >
      {people.length === 0 ? (
        <p className={cn('px-5 py-6 sm:px-6', A_META)}>{empty}</p>
      ) : (
        <ul>
          {people.map((p, i) => (
            <li key={`${p.userId}-${p.why}-${i}`} className="border-b border-[color:var(--line2)] last:border-b-0">
              <button
                type="button"
                onClick={() => onOpenRep(p.userId)}
                className={cn(
                  'group flex w-full items-center gap-3 px-5 py-3 text-left transition-colors sm:px-6',
                  'hover:bg-[color:var(--s2)]/55',
                  A_FOCUS,
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-[color:var(--t1)]">
                    {p.name}
                  </span>
                  <span className={cn('mt-0.5 block truncate', A_META)}>{p.why}</span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </ListPanel>
  );
}

export function ManagerStandupView({ reps, heatmap, onOpenRep, onAssignWeakSkill }: Props) {
  const brief = useMemo(() => buildManagerBrief(reps, heatmap), [reps, heatmap]);
  const [openTile, setOpenTile] = useState<TrafficTile['id'] | null>(null);
  const [openSnap, setOpenSnap] = useState<string | null>(null);

  const activeTile = brief.tiles.find((t) => t.id === openTile) ?? null;
  const activeSnap: SnapshotStat | null = brief.snapshot.find((s) => s.id === openSnap) ?? null;
  const maxBehindCount = Math.max(1, ...brief.lackingCourses.map((c) => c.behindCount));

  return (
    <ViewMotion>
      {/*
        Redesigned as a grid of standalone person cards instead of rows
        inside one bordered panel — the opposite structure from Readiness
        below (which is now a row-list), so the two sections read as
        distinct components rather than the same shape reused.
      */}
      <motion.section aria-label="Talk to these people today" variants={A_ITEM}>
        <div className="mb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-[color:var(--t2)]" aria-hidden />
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Talk to these people today
            </h2>
            {brief.morningQueue.length > 0 ? <CountPill>{brief.morningQueue.length}</CountPill> : null}
          </div>
          <p className={cn('hidden sm:block', A_META)}>One action each. If this list is empty, skip standup.</p>
        </div>

        {brief.morningQueue.length === 0 ? (
          <AnalyticsCard>
            <AllClearNote>Nobody needs you this morning.</AllClearNote>
          </AnalyticsCard>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {brief.morningQueue.map((row) => {
              const chip = PRIORITY[row.priority];
              return (
                <button
                  key={row.userId}
                  type="button"
                  onClick={() => onOpenRep(row.userId)}
                  className={cn(
                    ENTERPRISE_SURFACE_STATIC,
                    'group flex flex-col gap-3 p-4 text-left transition-colors hover:border-[color:var(--line)]',
                    A_FOCUS,
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[11.5px] font-semibold text-[color:var(--t2)]">
                        {initials(row.name)}
                      </span>
                      <span className="text-[14px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                        {row.name}
                      </span>
                    </div>
                    <span
                      className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.04em]"
                      style={{ color: chip.bar }}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <p className={A_BODY}>{row.why}</p>
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">{row.action}</p>
                  <span className="mt-auto flex items-center justify-end gap-1.5 pt-1 text-[13px] font-semibold text-[color:var(--t2)] transition-colors group-hover:text-[color:var(--blue)]">
                    Open
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </motion.section>

      <motion.section aria-label="Readiness metrics" variants={A_ITEM}>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Readiness
          </h2>
          <p className={A_META}>Select a metric to see the names behind it</p>
        </div>

        <ReadinessKpiCards
          tiles={brief.tiles}
          activeId={openTile}
          onSelect={(id) => {
            setOpenSnap(null);
            setOpenTile(openTile === id ? null : id);
          }}
        />

        <div
          className={cn(
            'grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            activeTile ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          )}
        >
          <div className="overflow-hidden">
            {activeTile ? (
              <DrilldownPanel
                title={activeTile.label}
                description={activeTile.actionHint}
                people={activeTile.people}
                empty={
                  activeTile.tone === 'green' ? 'Nothing to do here.' : 'No names for this number yet.'
                }
                onOpenRep={onOpenRep}
              />
            ) : null}
          </div>
        </div>
      </motion.section>

      <motion.div className="grid grid-cols-1 gap-4 xl:grid-cols-2" variants={A_STAGGER}>
        <AnalyticsCard className="flex flex-col">
          <CardHeading
            icon={Gauge}
            iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
            title="Where calls are weak"
            subtitle={
              brief.skillLeak
                ? `${brief.skillLeak.weakest.name} is the skill to fix first.`
                : 'Not enough scored practice yet. Run a few mocks this week.'
            }
          />
          {brief.skillLeak ? (
            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13px] text-[color:var(--t1)]">
                    {brief.skillLeak.weakest.name}
                    <ToneChip tone="amber">Fix first</ToneChip>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                      {brief.skillLeak.weakest.score}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAssignWeakSkill?.(brief.skillLeak!.weakest.name)}
                      className={cn(
                        'inline-flex h-8 items-center rounded-[8px] bg-[color:var(--blue)] px-3',
                        'text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90',
                        A_FOCUS,
                      )}
                    >
                      Assign drill
                    </button>
                  </div>
                </div>
                <ProgressBar value={brief.skillLeak.weakest.score} tone="amber" size="sm" />
              </div>

              {(
                [
                  { ...brief.skillLeak.strongest, label: 'Strong' as const },
                  ...(brief.skillLeak.ok
                    ? [{ ...brief.skillLeak.ok, label: 'Okay' as const }]
                    : []),
                ].filter(
                  (bar) =>
                    !(
                      bar.name === brief.skillLeak!.weakest.name &&
                      bar.score === brief.skillLeak!.weakest.score &&
                      !brief.skillLeak!.ok
                    ),
                )
              ).map((bar) => (
                <div key={`${bar.label}-${bar.name}`}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="text-[13px] text-[color:var(--t2)]">{bar.name}</span>
                    <span className="text-[13px] tabular-nums text-[color:var(--t2)]">{bar.score}</span>
                  </div>
                  <ProgressBar value={bar.score} tone="neutral" size="sm" />
                </div>
              ))}
            </div>
          ) : null}
        </AnalyticsCard>

        <ListPanel
          icon={UserPlus}
          iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
          title="New hires"
          description="Watch → Know → Practice → Certified → Live"
          count={brief.ramp.length}
        >
          {brief.ramp.length === 0 ? (
            <p className={cn('px-5 py-6 sm:px-6', A_META)}>No new hires in the last 45 days.</p>
          ) : (
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--line2)]">
                  <th className="px-5 py-2 text-left font-medium text-[color:var(--t3)] sm:px-6">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-[color:var(--t3)]">Day</th>
                  <th className="px-3 py-2 text-left font-medium text-[color:var(--t3)]">Stage</th>
                  <th className="px-5 py-2 text-right font-medium text-[color:var(--t3)] sm:px-6">Status</th>
                </tr>
              </thead>
              <tbody>
                {brief.ramp.map((row, i, arr) => (
                  <tr
                    key={row.userId}
                    className={cn(i < arr.length - 1 && 'border-b border-[color:var(--line2)]')}
                  >
                    <td className="px-5 py-3 sm:px-6">
                      <button
                        type="button"
                        onClick={() => onOpenRep(row.userId)}
                        className={cn(
                          'font-medium text-[color:var(--t1)] transition-colors hover:text-[color:var(--blue)]',
                          A_FOCUS,
                        )}
                      >
                        {row.name}
                      </button>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-[color:var(--t2)]">Day {row.day}</td>
                    <td className="px-3 py-3 text-[color:var(--t2)]">{row.stage}</td>
                    <td className="px-5 py-3 text-right sm:px-6">
                      <span
                        className={cn(
                          'font-medium',
                          row.onPlan ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
                        )}
                      >
                        {row.onPlan ? 'On plan' : 'Behind'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ListPanel>
      </motion.div>

      <motion.section aria-label="Courses falling behind" variants={A_ITEM}>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Courses falling behind
          </h2>
          <p className={A_META}>Select a name to open their readiness page</p>
        </div>

        {brief.lackingCourses.length === 0 ? (
          <AnalyticsCard>
            <AllClearNote>
              Every enrolled rep is keeping pace with their assigned modules.
            </AllClearNote>
          </AnalyticsCard>
        ) : (
          <AnalyticsCard className="p-0">
            <ul>
              {[...brief.lackingCourses]
                .sort((a, b) => b.behindCount - a.behindCount)
                .map((c, i, arr) => {
                  const tone: AnalyticsTone = c.behindCount >= 3 ? 'red' : 'amber';
                  return (
                    <li
                      key={c.moduleTitle}
                      className={cn(
                        'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6',
                        i < arr.length - 1 && 'border-b border-[color:var(--line2)]',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <IconWell icon={BookOpen} shell={WORKSPACE_KPI_ICON_SHELL.neutral} />
                        <p className="min-w-0 truncate text-[14px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
                          {c.moduleTitle}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 sm:w-[220px]">
                        <ProgressBar
                          value={(c.behindCount / maxBehindCount) * 100}
                          tone={tone}
                          size="sm"
                          className="flex-1"
                        />
                        <span
                          className={cn(
                            'shrink-0 text-[13px] font-medium tabular-nums',
                            tone === 'red' ? 'text-[color:var(--r)]' : 'text-[color:var(--a)]',
                          )}
                        >
                          {c.behindCount} behind
                        </span>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-x-1 gap-y-1 sm:w-[200px] sm:justify-end">
                        {c.people.map((p, pi) => (
                          <button
                            key={p.userId}
                            type="button"
                            onClick={() => onOpenRep(p.userId)}
                            className={cn(
                              'text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]',
                              A_FOCUS,
                            )}
                          >
                            {p.name}
                            {pi < c.people.length - 1 ? ',' : ''}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </AnalyticsCard>
        )}
      </motion.section>

      <motion.section aria-label="Secondary signals" variants={A_ITEM}>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[13px] font-medium tracking-[-0.01em] text-[color:var(--t2)]">
            Also watch
          </h2>
          <p className={A_META}>Same rule — select a number for the names</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {brief.snapshot.map((stat, i) => {
            const meta = SNAP_META[stat.id] ?? {
              icon: Activity,
              shell: WORKSPACE_KPI_ICON_SHELL.neutral,
            };
            return (
              <WorkspaceKpiStatisticCard
                key={stat.id}
                title={stat.label}
                valueDisplay={stat.value}
                priorDisplay={stat.hint}
                motionDelayMs={i * 55}
                headerIcon={meta.icon}
                headerIconShellClassName={meta.shell}
                selected={openSnap === stat.id}
                onClick={() => {
                  setOpenTile(null);
                  setOpenSnap(openSnap === stat.id ? null : stat.id);
                }}
                ariaLabel={`${stat.label}: ${stat.value}. ${stat.hint}`}
              />
            );
          })}
        </div>

        <div
          className={cn(
            'grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            activeSnap ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          )}
        >
          <div className="overflow-hidden">
            {activeSnap ? (
              <DrilldownPanel
                title={activeSnap.label}
                description={activeSnap.hint}
                people={activeSnap.people}
                empty="Nobody in this list."
                onOpenRep={onOpenRep}
              />
            ) : null}
          </div>
        </div>
      </motion.section>
    </ViewMotion>
  );
}