'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
  AdminTableAction,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { adminTrainingScenariosQueryKey } from '@/components/library/LibraryTrainingScenariosSection';
import { Input } from '@/components/ui/input';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  fetchAdminTrainingScenarioStarters,
  fetchAdminTrainingScenarios,
} from '@/features/hatch-admin/api';
import { buildCoachingQueue, scoreTone } from '@/lib/analytics/voiceCoachingQueue';
import { useAuthStore } from '@/store/authStore';

const TRAINING_HUB_PATH = '/training';

type Props = {
  perRep: VoiceLiveAnalyticsPayload['per_rep'];
  scopeLabel?: string;
  onRepClick?: (userId: string) => void;
};

export function VoiceRepCoachingQueuePanel({ perRep, scopeLabel, onRepClick }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState('');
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

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return queue;
    return queue.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.focusSkill.toLowerCase().includes(q) ||
        (r.matchedScenario?.title.toLowerCase().includes(q) ?? false),
    );
  }, [queue, q]);

  const scopeSuffix =
    scopeLabel && scopeLabel !== 'All reps' ? ` for ${scopeLabel}` : '';

  if (perRep.length === 0) {
    return (
      <EmptyPanel
        title="No rep activity"
        hint="When reps practice in the Training Hub, the coaching queue will populate here."
      />
    );
  }

  return (
    <AdminBlock
        title="Rep coaching queue"
        subtitle={`Prioritized by score, drop off, and skill gaps${scopeSuffix}. Assign a scenario matched to each rep's weakest area in Training Hub.`}
        action={
          <div className="relative w-full sm:max-w-[280px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reps or skills"
              className="h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9"
              aria-label="Search coaching queue"
            />
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyPanel
            title={q ? 'No matches' : 'Team looks healthy'}
            hint={
              q
                ? 'Try another name or skill.'
                : 'No reps flagged for coaching in this window. Check the Reps tab for full roster.'
            }
            minHeight={0}
          />
        ) : (
          <AdminDetailTable
            columns={[
              'Rep',
              { label: 'Avg score', align: 'right' },
              'Focus skill',
              { label: 'Sessions', align: 'right' },
              'Recommended drill',
              'Status',
              { label: '', className: 'w-10' },
            ]}
            scrollable
            empty="No reps in queue."
            rows={filtered.map((row) => ({
              key: row.userId,
              onClick: onRepClick ? () => onRepClick(row.userId) : undefined,
              cells: [
                <span key="n" className="font-medium text-[color:var(--t1)]">
                  {row.name}
                </span>,
                row.avgScore == null ? (
                  ADMIN_EMPTY
                ) : (
                  <AdminPill key="sc" tone={scoreTone(row.avgScore)}>
                    {row.avgScore}
                  </AdminPill>
                ),
                <span key="sk" className="text-[12px] text-[color:var(--t2)]">
                  {row.focusSkill}
                  {row.weakestScore != null ? (
                    <span className="tabular-nums text-[color:var(--t2)]"> · {row.weakestScore}</span>
                  ) : null}
                </span>,
                <span key="sess" className="tabular-nums text-[12px] text-[color:var(--t2)]">
                  {row.completedSessions}/{row.sessionCount}
                  {row.abandonPct != null && row.abandonPct > 0 ? (
                    <span className="text-[color:var(--a)]"> · {row.abandonPct}% drop</span>
                  ) : null}
                </span>,
                <span key="drill" className="max-w-[14rem] truncate text-[12px] text-[color:var(--t2)]">
                  {row.alreadyAssigned && row.assignedScenarioTitle
                    ? `Assigned: ${row.assignedScenarioTitle}`
                    : row.matchedScenario?.title ??
                      row.recommendedStarter ??
                      'Generate from DNA starter'}
                </span>,
                <AdminPill key="st" tone={row.statusTone}>
                  {row.statusLabel}
                </AdminPill>,
                <AdminTableAction
                  key="act"
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(TRAINING_HUB_PATH);
                  }}
                >
                  Assign
                </AdminTableAction>,
              ],
            }))}
          />
        )}
      </AdminBlock>
  );
}
