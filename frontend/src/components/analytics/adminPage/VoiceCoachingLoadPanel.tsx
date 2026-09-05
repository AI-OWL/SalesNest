'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Moon,
  TrendingDown,
  UserX,
} from 'lucide-react';
import {
  A_FOCUS,
  A_META,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_DENSE_GAP,
  ADMIN_EMPTY,
  AdminBlock,
  AdminDenseDelta,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { scoreTone } from '@/lib/analytics/voiceAnalyticsDerived';
import {
  formatMomentTimestamp,
  type CoachingFilterId,
  type VoiceCoachingCommandView,
  type VoiceCoachingPriority,
} from '@/lib/analytics/voiceCoachingCommand';
import { cn } from '@/lib/utils';

type Props = {
  command: VoiceCoachingCommandView;
  onRepClick?: (userId: string) => void;
};

const TILE_ICON = {
  below_60: AlertTriangle,
  declining: TrendingDown,
  idle: Moon,
  unscored: UserX,
} as const;

const TILE_SHELL = {
  below_60: WORKSPACE_KPI_ICON_SHELL.orange,
  declining: WORKSPACE_KPI_ICON_SHELL.amber,
  idle: WORKSPACE_KPI_ICON_SHELL.violet,
  unscored: WORKSPACE_KPI_ICON_SHELL.neutral,
} as const;

function urgencyTone(u: VoiceCoachingPriority['urgency']) {
  return u === 'red' ? 'red' : u === 'amber' ? 'amber' : 'neutral';
}

export function VoiceCoachingLoadPanel({ command, onRepClick }: Props) {
  const [filter, setFilter] = useState<CoachingFilterId | null>(null);

  const queue = useMemo(() => {
    if (!filter) return command.priorityQueue;
    return command.priorityQueue.filter((r) => r.filterTags.includes(filter));
  }, [command.priorityQueue, filter]);

  const activeTile = filter;

  return (
    <div className={cn('space-y-4', ADMIN_DENSE_GAP)}>
      <div>
        <div className="mb-3 min-w-0">
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Coaching filters
          </h3>
          <p className={cn('mt-1', A_META)}>
            Tap a tile to focus the priority queue — same signals, actionable list.
          </p>
        </div>
        <div className={cn('grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4', ADMIN_DENSE_GAP)}>
          {command.filterTiles.map((tile) => {
            const selected = activeTile === tile.id;
            const Icon = TILE_ICON[tile.id];
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setFilter(selected ? null : tile.id)}
                aria-pressed={selected}
                className={cn(
                  ENTERPRISE_SURFACE_STATIC,
                  'flex h-full min-h-[148px] flex-col p-4 text-left transition-[box-shadow,background-color,border-color] sm:p-5',
                  selected
                    ? 'border-[color:var(--blue)]/45 bg-[color:var(--bt)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--blue)_28%,transparent)]'
                    : 'hover:bg-[color:var(--s2)]/40',
                  A_FOCUS,
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                      TILE_SHELL[tile.id],
                    )}
                    aria-hidden
                  >
                    <Icon className="size-[17px]" strokeWidth={2} />
                  </span>
                  <AdminPill tone={tile.tone}>
                    {tile.count === 0 ? 'Clear' : tile.count}
                  </AdminPill>
                </div>
                <div className="mt-3 min-w-0 flex-1">
                  <p className="text-[12px] font-medium text-[color:var(--t2)]">{tile.label}</p>
                  <p className="mt-1 text-[28px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[color:var(--t1)]">
                    {tile.count}
                  </p>
                  <p className={cn('mt-2 line-clamp-2 text-[11.5px] leading-snug', A_META)}>
                    {tile.hint}
                  </p>
                </div>
                <div className="mt-3 border-t border-[color:var(--line2)]/80 pt-3">
                  {tile.people.length > 0 ? (
                    <p className="truncate text-[11px] text-[color:var(--t2)]">
                      {tile.people.join(' · ')}
                      {tile.count > tile.people.length ? ` +${tile.count - tile.people.length}` : ''}
                    </p>
                  ) : (
                    <p className="text-[11px] text-[color:var(--t3)]">No one in this bucket</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <AdminBlock
        title="Coaching priority"
        subtitle={
          filter
            ? `Filtered to ${command.filterTiles.find((t) => t.id === filter)?.label ?? filter} — tap the tile again to clear.`
            : 'Ranked who to coach this morning, why, and what to do next.'
        }
      >
        <AdminDetailTable
          density="compact"
          scrollable
          columns={[
            { label: 'Rep', align: 'left' },
            { label: 'Why', align: 'left' },
            { label: 'Action', align: 'left' },
            { label: 'Score', align: 'right' },
            { label: 'Last scored', align: 'right' },
          ]}
          empty={
            filter
              ? 'No reps in this filter — clear the tile or try another.'
              : 'When scores drop, idle days pile up, or sessions go unscored, reps land here with a concrete next step.'
          }
          rows={queue.map((row) => ({
            key: row.userId,
            onClick: () => onRepClick?.(row.userId),
            cells: [
              <div key="n" className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                    {row.name}
                  </span>
                  <AdminPill tone={urgencyTone(row.urgency)}>
                    {row.urgency === 'red' ? 'Urgent' : row.urgency === 'amber' ? 'Watch' : 'Check'}
                  </AdminPill>
                </div>
                {row.moments.length > 0 ? (
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[color:var(--t2)]">
                    {row.moments
                      .slice(0, 2)
                      .map((m) => {
                        const t = formatMomentTimestamp(m.timestampSeconds);
                        return t ? `${m.label} at ${t}` : m.label;
                      })
                      .join(' · ')}
                  </p>
                ) : null}
              </div>,
              <p key="w" className="max-w-[28ch] text-[12.5px] leading-snug text-[color:var(--t1)]">
                {row.why}
              </p>,
              <span key="a" className="text-[12.5px] font-medium text-[color:var(--blue)]">
                {row.suggestedAction}
              </span>,
              <span key="s" className="text-[13px] font-semibold tabular-nums">
                {row.avgScore == null ? (
                  <span className="text-[color:var(--t3)]">{ADMIN_EMPTY}</span>
                ) : (
                  <ToneChip tone={scoreTone(row.avgScore)} className="tabular-nums">
                    {Math.round(row.avgScore)}
                  </ToneChip>
                )}
              </span>,
              <span key="d" className="text-[12px] tabular-nums text-[color:var(--t2)]">
                {row.lastScoredLabel}
              </span>,
            ],
          }))}
        />
      </AdminBlock>
    </div>
  );
}

type EffectivenessProps = {
  rows: VoiceCoachingCommandView['effectiveness'];
  onRepClick?: (userId: string) => void;
};

export function VoiceCoachingEffectivenessPanel({ rows, onRepClick }: EffectivenessProps) {
  const tableShell = cn(
    'flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px]',
    'border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))]',
    'bg-[color:var(--s3)]',
  );

  return (
    <AdminBlock
      title="Coaching effectiveness"
      subtitle="Before → after around recent practice — is coaching sticking?"
      className="h-full"
    >
      {rows.length === 0 ? (
        <div className={cn(tableShell, 'justify-center px-4 py-5')}>
          <p className="text-[12.5px] leading-relaxed text-[color:var(--t2)]">
            Not enough scored history yet. Need two+ scored sessions per rep in this period to
            measure before/after movement.
          </p>
        </div>
      ) : (
        <div className={tableShell}>
          <AdminDetailTable
            density="tight"
            variant="embedded"
            className="h-full min-h-0 flex-1 rounded-none border-0 bg-transparent"
            fillHeight
            columns={[
              { label: 'Rep', align: 'left' },
              { label: 'Skill', align: 'left' },
              { label: 'Before', align: 'right' },
              { label: 'After', align: 'right' },
              { label: 'Delta', align: 'right' },
              { label: 'Days since', align: 'right' },
            ]}
            empty="Not enough scored history yet."
            rows={rows.map((row) => ({
              key: `${row.userId}-${row.detail}`,
              onClick: () => onRepClick?.(row.userId),
              cells: [
                <span
                  key="n"
                  className="truncate text-[12.5px] font-semibold text-[color:var(--t1)]"
                >
                  {row.name}
                </span>,
                <span key="sk" className="truncate text-[12px] text-[color:var(--t2)]">
                  {row.skillLabel ?? 'Overall'}
                </span>,
                <span key="b" className="tabular-nums text-[12.5px] text-[color:var(--t1)]">
                  {row.beforeScore == null ? ADMIN_EMPTY : Math.round(row.beforeScore)}
                </span>,
                <span key="a" className="tabular-nums text-[12.5px] text-[color:var(--t1)]">
                  {row.afterScore == null ? (
                    ADMIN_EMPTY
                  ) : (
                    <ToneChip tone={scoreTone(row.afterScore)} className="tabular-nums">
                      {Math.round(row.afterScore)}
                    </ToneChip>
                  )}
                </span>,
                <AdminDenseDelta key="d" value={row.delta} />,
                <span key="days" className="tabular-nums text-[12px] text-[color:var(--t2)]">
                  {row.daysSinceCoached == null
                    ? ADMIN_EMPTY
                    : row.daysSinceCoached === 0
                      ? 'Today'
                      : `${row.daysSinceCoached}d`}
                </span>,
              ],
            }))}
          />
        </div>
      )}
    </AdminBlock>
  );
}
