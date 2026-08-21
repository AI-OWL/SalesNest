'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LibraryScenarioAssignPicker } from '@/components/library/LibraryScenarioAssignPicker';
import { ADMIN_TRAINING_SCENARIOS_QUERY_KEY } from '@/components/library/LibraryTrainingScenariosSection';
import {
  fetchAdminTrainingScenarioPracticeStatus,
  fetchAnalyticsSearchableMembers,
  patchAdminTrainingScenarioAssignees,
} from '@/features/hatch-admin/api';
import type { PlaygroundScenario } from '@/features/playground/api';

const ORG_SCENARIO_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAssignableHubScenarioId(id: string): boolean {
  return ORG_SCENARIO_ID.test(id);
}

function displayTitle(title: string): string {
  return title
    .replace(/\s*[—–-]\s*/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AdminAssignScenarioDialog({
  scenario,
  open,
  onOpenChange,
}: {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const scenarioId = scenario?.id ?? '';
  const canAssign = Boolean(scenarioId && isAssignableHubScenarioId(scenarioId));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const membersQuery = useQuery({
    queryKey: ['admin-analytics-members'],
    enabled: open,
    queryFn: async () => {
      const res = await fetchAnalyticsSearchableMembers();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load teammates');
      return res.data.members;
    },
  });

  const practiceQuery = useQuery({
    queryKey: ['admin-scenario-practice', scenarioId],
    enabled: open && Boolean(scenarioId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioPracticeStatus(scenarioId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load practice status');
      return res.data;
    },
  });

  useEffect(() => {
    if (!open) return;
    setSelectedIds(practiceQuery.data?.assigned_user_ids ?? []);
  }, [open, scenarioId, practiceQuery.data?.assigned_user_ids]);

  const practiceByUserId = useMemo(() => {
    const out: Record<string, { completed: boolean; best_score: number | null }> = {};
    for (const row of practiceQuery.data?.members ?? []) {
      out[row.user_id] = { completed: row.completed, best_score: row.best_score };
    }
    return out;
  }, [practiceQuery.data]);

  const assignMutation = useMutation({
    mutationFn: async (assigneeIds: string[]) => {
      const res = await patchAdminTrainingScenarioAssignees(scenarioId, assigneeIds);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not assign scenario');
      return res.data.scenario;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['playground-scenarios-hub'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-scenario-practice', scenarioId] });
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/60 backdrop-blur-sm"
        className="gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-2xl sm:max-w-[min(calc(100vw-1.5rem),540px)]"
      >
        <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-6 py-5 pr-12">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Assign to reps
            </p>
            <DialogTitle className="text-[1.25rem] font-semibold leading-snug tracking-tight">
              {scenario?.title ? displayTitle(scenario.title) : 'Choose teammates'}
            </DialogTitle>
            <DialogDescription className="max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
              Select who should practice this scenario. If a rep already completed it, their score
              shows on the right.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="sn-scrollbar-none max-h-[min(54vh,460px)] overflow-y-auto px-6 py-5">
          {!canAssign ? (
            <div className="rounded-xl bg-[color:var(--s3)] p-4 ring-1 ring-[color:var(--line2)]">
              <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                This catalog card isn’t stored in your workspace yet, so it can’t be assigned. Generate
                scenarios from Company DNA, then assign those cards.
              </p>
            </div>
          ) : (
            <LibraryScenarioAssignPicker
              key={`${scenarioId}:${(practiceQuery.data?.assigned_user_ids ?? []).join(',')}`}
              appearance="hub"
              members={membersQuery.data ?? []}
              membersLoading={membersQuery.isPending || practiceQuery.isPending}
              initialIds={practiceQuery.data?.assigned_user_ids ?? []}
              submitting={assignMutation.isPending}
              submitLabel="Assign"
              hideActions
              onSubmit={() => undefined}
              onSelectionChange={setSelectedIds}
              practiceByUserId={practiceQuery.isSuccess ? practiceByUserId : undefined}
            />
          )}

          {assignMutation.isError ? (
            <p className="mt-3 text-[13px] text-[color:var(--r)]" role="alert">
              {assignMutation.error instanceof Error
                ? assignMutation.error.message
                : 'Could not assign this scenario'}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s3)]/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-[color:var(--t3)]">
            {canAssign ? `${selectedIds.length} selected` : 'You can generate scenarios from Training Hub'}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={assignMutation.isPending}
              className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            >
              Back
            </button>
            {canAssign ? (
              <button
                type="button"
                disabled={selectedIds.length === 0 || assignMutation.isPending}
                onClick={() => assignMutation.mutate(selectedIds)}
                className="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(79,142,247,0.55)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {assignMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Assigning
                  </>
                ) : (
                  'Assign'
                )}
              </button>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
