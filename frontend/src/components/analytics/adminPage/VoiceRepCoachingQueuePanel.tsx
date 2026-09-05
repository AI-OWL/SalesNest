'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Search } from 'lucide-react';
import { A_FOCUS, EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminIndexCell,
  AdminTableAction,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { adminTrainingScenariosQueryKey } from '@/components/library/LibraryTrainingScenariosSection';
import { Input } from '@/components/ui/input';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  fetchAdminTrainingScenarioStarters,
  fetchAdminTrainingScenarios,
} from '@/features/hatch-admin/api';
import { buildCoachingQueue } from '@/lib/analytics/voiceCoachingQueue';
import { scoreFill } from '@/lib/analytics/voiceAnalyticsDerived';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const TRAINING_HUB_PATH = '/training';

type PriorityFilter = 'all' | 'high' | 'med';

type Props = {
  perRep: VoiceLiveAnalyticsPayload['per_rep'];
  onRepClick?: (userId: string) => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function priorityMeta(severity: number): {
  label: string;
  filter: Exclude<PriorityFilter, 'all'>;
  dot: string;
} {
  if (severity >= 55) return { label: 'High', filter: 'high', dot: 'var(--r)' };
  if (severity >= 30) return { label: 'Med', filter: 'med', dot: 'var(--a)' };
  return { label: 'Low', filter: 'med', dot: 'var(--t3)' };
}

function ScoreText({ value }: { value: number | null }) {
  if (value == null) {
    return <span className="tabular-nums text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
  }
  const rounded = Math.round(value);
  return (
    <span
      className="text-[13px] font-semibold tabular-nums tracking-[-0.02em]"
      style={{ color: scoreFill(rounded) }}
    >
      {rounded}
    </span>
  );
}

export function VoiceRepCoachingQueuePanel({ perRep, onRepClick }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const userId = useAuthStore((s) => s.user?.id);

  const scenariosQuery = useQuery({
    queryKey: adminTrainingScenariosQueryKey(userId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarios();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load scenarios');
      return res.data.scenarios;
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
    refetchOnMount: 'always',
  });

  const startersQuery = useQuery({
    queryKey: ['admin-training-scenario-starters', userId ?? 'anonymous'],
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioStarters();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load starters');
      return res.data.starters;
    },
    enabled: Boolean(userId),
    staleTime: 120_000,
    refetchOnMount: 'always',
  });

  const queue = useMemo(
    () => buildCoachingQueue(perRep, scenariosQuery.data ?? [], startersQuery.data ?? []),
    [perRep, scenariosQuery.data, startersQuery.data],
  );

  const highCount = queue.filter((r) => r.severity >= 55).length;
  const medCount = queue.filter((r) => r.severity >= 30 && r.severity < 55).length;

  const filtered = useMemo(() => {
    let list = queue;
    if (priorityFilter === 'high') list = list.filter((r) => r.severity >= 55);
    if (priorityFilter === 'med') list = list.filter((r) => r.severity >= 30 && r.severity < 55);
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.focusSkill.toLowerCase().includes(q) ||
        (r.matchedScenario?.title.toLowerCase().includes(q) ?? false) ||
        (r.assignedScenarioTitle?.toLowerCase().includes(q) ?? false),
    );
  }, [queue, priorityFilter, query]);

  if (perRep.length === 0) {
    return (
      <EmptyPanel
        title="No rep activity"
        hint="When reps practice in the Training Hub, the coaching queue will populate here."
      />
    );
  }

  const filters: { id: PriorityFilter; label: string; count?: number }[] = [
    { id: 'all', label: 'All', count: queue.length },
    { id: 'high', label: 'High', count: highCount },
    { id: 'med', label: 'Medium', count: medCount },
  ];

  return (
    <AdminBlock
      title="Coaching queue"
      subtitle={
        highCount > 0
          ? `${highCount} high priority — coach these first, then assign a matching drill.`
          : `Ordered by score, drop-off, and skill gaps · ${queue.length} in queue`
      }
    >
      <AdminDetailTable
        density="compact"
        scrollable
        primaryColumn={1}
        toolbar={
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPriorityFilter(f.id)}
                  className={cn(
                    'rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors',
                    priorityFilter === f.id
                      ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                      : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                    A_FOCUS,
                  )}
                >
                  {f.label}
                  {f.count != null ? (
                    <span className="ml-1.5 tabular-nums text-[color:var(--t3)]">{f.count}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:max-w-[240px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search reps or skills"
                className="h-9 rounded-[10px] border-[color:color-mix(in_oklab,var(--t3)_38%,var(--s3))] bg-[color:var(--s1)] pl-9 text-[13px] shadow-none"
                aria-label="Search coaching queue"
              />
            </div>
          </div>
        }
        footerLabel={`${filtered.length} of ${queue.length}`}
        columns={[
          { label: '#', className: 'w-10' },
          'Rep',
          { label: 'Avg', align: 'right' },
          'Focus skill',
          { label: 'Sessions', align: 'right' },
          'Recommended drill',
          { label: '', className: 'w-[88px]' },
        ]}
        empty={
          query.trim() || priorityFilter !== 'all'
            ? 'No reps match this filter.'
            : 'No reps flagged for coaching in this window.'
        }
        rows={filtered.map((row, index) => {
          const priority = priorityMeta(row.severity);
          const drillLabel = row.alreadyAssigned && row.assignedScenarioTitle
            ? row.assignedScenarioTitle
            : row.matchedScenario?.title ??
              row.recommendedStarter ??
              'Open Training Hub to assign';

          return {
            key: row.userId,
            onClick: onRepClick ? () => onRepClick(row.userId) : undefined,
            cells: [
              <div key="rank" className="flex items-center gap-2">
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: priority.dot }}
                  title={priority.label}
                  aria-label={priority.label}
                />
                <AdminIndexCell value={index + 1} />
              </div>,
              <div key="rep" className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[10px] font-semibold tracking-wide text-[color:var(--t2)]">
                  {initials(row.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                    {row.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">
                    {row.statusLabel}
                    {row.abandonPct != null && row.abandonPct >= 25
                      ? ` · ${row.abandonPct}% drop`
                      : ''}
                  </p>
                </div>
              </div>,
              <ScoreText key="avg" value={row.avgScore} />,
              <div key="focus" className="min-w-0 max-w-[12rem]">
                <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                  {row.focusSkill}
                </p>
                {row.weakestScore != null ? (
                  <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
                    Skill score {Math.round(row.weakestScore)}
                  </p>
                ) : null}
              </div>,
              <div key="sess" className="text-right">
                <p className="tabular-nums text-[13px] font-medium text-[color:var(--t1)]">
                  {row.completedSessions}
                  <span className="font-normal text-[color:var(--t3)]">/{row.sessionCount}</span>
                </p>
                {row.completionPct != null ? (
                  <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
                    {row.completionPct}% done
                  </p>
                ) : null}
              </div>,
              <div key="drill" className="min-w-0 max-w-[18rem]">
                <p
                  className={cn(
                    'truncate text-[13px]',
                    row.alreadyAssigned
                      ? 'font-medium text-[color:var(--t1)]'
                      : 'text-[color:var(--t2)]',
                  )}
                  title={drillLabel}
                >
                  {drillLabel}
                </p>
                <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
                  {row.alreadyAssigned ? 'Already assigned' : 'Suggested next drill'}
                </p>
              </div>,
              <AdminTableAction
                key="act"
                onClick={(e) => {
                  e.stopPropagation();
                  router.push(TRAINING_HUB_PATH);
                }}
              >
                <span className="inline-flex items-center gap-1">
                  Assign
                  <ArrowUpRight className="size-3.5 opacity-70" aria-hidden />
                </span>
              </AdminTableAction>,
            ],
          };
        })}
      />
    </AdminBlock>
  );
}
