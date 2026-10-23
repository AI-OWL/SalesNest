'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Headphones } from 'lucide-react';
import {
  deleteAdminTrainingScenario,
  fetchAdminTrainingScenarios,
} from '@/features/hatch-admin/api';
import { ScenarioGrid } from '@/features/playground/components/ScenarioGrid';
import type { PlaygroundScenario } from '@/features/playground/api';
import { adminRowToPlaygroundScenario } from '@/features/training/adminScenarioAdapter';
import { LibraryCourseSearchInput } from '@/components/library/LibraryCourseListToolbar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { useAuthStore } from '@/store/authStore';

/** Prefix — use with invalidateQueries to clear all users' cached lists. */
export const ADMIN_TRAINING_SCENARIOS_QUERY_KEY = ['admin-training-scenarios'] as const;

/** Per-user key so Account A’s scenarios never flash under Account B. */
export function adminTrainingScenariosQueryKey(userId: string | undefined | null) {
  return [...ADMIN_TRAINING_SCENARIOS_QUERY_KEY, userId ?? 'anonymous'] as const;
}

type LibraryTrainingScenariosSectionProps = {
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
  onAssign?: (scenario: PlaygroundScenario) => void;
};

export function LibraryTrainingScenariosSection({
  onSelect,
  onAssign,
}: LibraryTrainingScenariosSectionProps) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: adminTrainingScenariosQueryKey(userId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarios();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load scenarios');
      return res.data.scenarios;
    },
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    // AppShell clears RQ on account switch; skip remount refetch storms.
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const scenarios = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const playgroundScenarios = useMemo(
    () => scenarios.map(adminRowToPlaygroundScenario),
    [scenarios],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playgroundScenarios;
    return playgroundScenarios.filter((s) => {
      const hay = `${s.title} ${s.persona_name} ${s.description ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [playgroundScenarios, searchQuery]);

  const removeMutation = useMutation({
    mutationFn: async (scenarioId: string) => {
      const res = await deleteAdminTrainingScenario(scenarioId);
      if (res.error) throw new Error(res.error);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['playground-scenarios-hub'] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const handleRemove = (scenario: PlaygroundScenario) => {
    if (window.confirm(`Remove “${scenario.title}”?`)) {
      removeMutation.mutate(scenario.id);
    }
  };

  return (
    <div className="space-y-4">
      {scenarios.length > 0 ? (
        <LibraryCourseSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search scenarios…"
          className="w-full lg:max-w-sm lg:flex-none"
        />
      ) : null}

      {error ? (
        <p
          className="rounded-lg border px-3 py-2 text-sn-sm font-medium"
          style={{ borderColor: 'var(--line2)', background: 'var(--rt)', color: 'var(--r)' }}
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {listQuery.isPending ? (
        <div className="py-8" aria-busy="true">
          <RouteMorphLoading label="Loading scenarios" variant="embedded" />
        </div>
      ) : scenarios.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl bg-[color:var(--s2)]/60 px-6 py-14 text-center sm:px-10 sm:py-16"
          role="status"
        >
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-[color:var(--s3)]">
            <Headphones className="size-6 text-[color:var(--blue)]" aria-hidden />
          </div>
          <h3 className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">No scenarios yet</h3>
          <p className="mx-auto mt-2 max-w-[44ch] text-sn-base leading-relaxed text-[color:var(--t2)]">
            Describe a buyer below to create a scenario, or pick one from your scenario library.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl bg-[color:var(--s2)]/60 px-6 py-11 text-center"
          role="status"
        >
          <p className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">No scenarios match your search</p>
          <button
            type="button"
            className="mt-4 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
            onClick={() => setSearchQuery('')}
          >
            Clear search
          </button>
        </div>
      ) : (
        <ScenarioGrid
          scenarios={filtered}
          loading={false}
          onSelect={onSelect}
          variant="soft"
          onAssign={onAssign}
          onRemove={handleRemove}
        />
      )}
    </div>
  );
}
