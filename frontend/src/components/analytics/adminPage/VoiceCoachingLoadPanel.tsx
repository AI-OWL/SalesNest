'use client';

import { useMemo, useState } from 'react';
import {
  A_FOCUS,
  AnalyticsInlineEmpty,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDenseDelta,
  AdminDetailTable,
  AdminPill,
  SELECT_TRIGGER_COMPACT,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { VOICE_COACHING_PANEL_SHELL } from '@/components/analytics/adminPage/voiceCoachingLayout';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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

type FilterValue = 'all' | CoachingFilterId;

function urgencyTone(u: VoiceCoachingPriority['urgency']) {
  return u === 'red' ? 'red' : u === 'amber' ? 'amber' : 'neutral';
}

function CoachingSignalSelect({
  value,
  onChange,
  tiles,
  total,
}: {
  value: FilterValue;
  onChange: (v: FilterValue) => void;
  tiles: VoiceCoachingCommandView['filterTiles'];
  total: number;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as FilterValue)}>
      <SelectTrigger
        className={cn(A_FOCUS, SELECT_TRIGGER_COMPACT, 'h-9 w-full min-w-[11rem] sm:w-[15rem]')}
        aria-label="Filter coaching priority"
      >
        <SelectValue placeholder="All signals" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All signals ({total})</SelectItem>
        {tiles.map((tile) => (
          <SelectItem key={tile.id} value={tile.id}>
            {tile.label} ({tile.count})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function VoiceCoachingLoadPanel({ command, onRepClick }: Props) {
  const [filter, setFilter] = useState<FilterValue>('all');

  const queue = useMemo(() => {
    if (filter === 'all') return command.priorityQueue;
    return command.priorityQueue.filter((r) => r.filterTags.includes(filter));
  }, [command.priorityQueue, filter]);

  const filterLabel =
    filter === 'all'
      ? `${queue.length} reps`
      : command.filterTiles.find((t) => t.id === filter)?.label ?? 'Filtered';

  return (
    <AdminBlock
      title="Coaching priority"
      action={
        <CoachingSignalSelect
          value={filter}
          onChange={setFilter}
          tiles={command.filterTiles}
          total={command.priorityQueue.length}
        />
      }
      actionClassName="w-full sm:max-w-none sm:w-auto"
    >
      <p className="-mt-2 mb-1 text-sn-xs text-[color:var(--t3)]">{filterLabel}</p>
      <AdminDetailTable
        density="compact"
        scrollable
        disableDataToolbar
        builtinSearch={false}
        columns={[
          { label: 'Rep', align: 'left' },
          { label: 'Why', align: 'left' },
          { label: 'Action', align: 'left' },
          { label: 'Score', align: 'right' },
          { label: 'Last scored', align: 'right' },
        ]}
        empty={filter !== 'all' ? 'No matches' : 'No one flagged yet'}
        rows={queue.map((row) => ({
          key: row.userId,
          onClick: () => onRepClick?.(row.userId),
          cells: [
            <div key="n" className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                  {row.name}
                </span>
                <AdminPill tone={urgencyTone(row.urgency)}>
                  {row.urgency === 'red' ? 'Urgent' : row.urgency === 'amber' ? 'Watch' : 'Check'}
                </AdminPill>
              </div>
              {row.moments.length > 0 ? (
                <p className="mt-1 line-clamp-2 text-sn-xs leading-snug text-[color:var(--t2)]">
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
            <p key="w" className="max-w-[28ch] text-sn-sm leading-snug text-[color:var(--t1)]">
              {row.why}
            </p>,
            <span key="a" className="text-sn-sm font-medium text-[color:var(--blue)]">
              {row.suggestedAction}
            </span>,
            <span key="s" className="text-sn-sm font-semibold tabular-nums">
              {row.avgScore == null ? (
                <span className="text-[color:var(--t3)]">{ADMIN_EMPTY}</span>
              ) : (
                <ToneChip tone={scoreTone(row.avgScore)} className="tabular-nums">
                  {Math.round(row.avgScore)}
                </ToneChip>
              )}
            </span>,
            <span key="d" className="text-sn-xs tabular-nums text-[color:var(--t2)]">
              {row.lastScoredLabel}
            </span>,
          ],
        }))}
      />
    </AdminBlock>
  );
}

type EffectivenessProps = {
  rows: VoiceCoachingCommandView['effectiveness'];
  onRepClick?: (userId: string) => void;
};

export function VoiceCoachingEffectivenessPanel({ rows, onRepClick }: EffectivenessProps) {
  return (
    <AdminBlock title="Coaching effectiveness" className="flex h-full min-h-0 flex-col">
      <div className={cn(VOICE_COACHING_PANEL_SHELL, 'h-full')}>
        {rows.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-4 py-5">
            <AnalyticsInlineEmpty
              title="Not enough history yet"
              hint="Need two scored sessions per rep."
            />
          </div>
        ) : (
          <AdminDetailTable
            density="tight"
            variant="embedded"
            className="h-full min-h-0 flex-1 rounded-none border-0 bg-transparent"
            fillHeight
            disableDataToolbar
            builtinSearch={false}
            columns={[
              { label: 'Rep', align: 'left' },
              { label: 'Skill', align: 'left' },
              { label: 'Before', align: 'right' },
              { label: 'After', align: 'right' },
              { label: 'Delta', align: 'right' },
              { label: 'Days since', align: 'right' },
            ]}
            empty="Not enough history yet"
            rows={rows.map((row) => ({
              key: `${row.userId}-${row.detail}`,
              onClick: () => onRepClick?.(row.userId),
              cells: [
                <span
                  key="n"
                  className="truncate text-sn-sm font-semibold text-[color:var(--t1)]"
                >
                  {row.name}
                </span>,
                <span key="sk" className="truncate text-sn-xs text-[color:var(--t2)]">
                  {row.skillLabel ?? 'Overall'}
                </span>,
                <span key="b" className="tabular-nums text-sn-sm text-[color:var(--t1)]">
                  {row.beforeScore == null ? ADMIN_EMPTY : Math.round(row.beforeScore)}
                </span>,
                <span key="a" className="tabular-nums text-sn-sm text-[color:var(--t1)]">
                  {row.afterScore == null ? (
                    ADMIN_EMPTY
                  ) : (
                    <ToneChip tone={scoreTone(row.afterScore)} className="tabular-nums">
                      {Math.round(row.afterScore)}
                    </ToneChip>
                  )}
                </span>,
                <AdminDenseDelta key="d" value={row.delta} />,
                <span key="days" className="tabular-nums text-sn-xs text-[color:var(--t2)]">
                  {row.daysSinceCoached == null
                    ? ADMIN_EMPTY
                    : row.daysSinceCoached === 0
                      ? 'Today'
                      : `${row.daysSinceCoached}d`}
                </span>,
              ],
            }))}
          />
        )}
      </div>
    </AdminBlock>
  );
}
