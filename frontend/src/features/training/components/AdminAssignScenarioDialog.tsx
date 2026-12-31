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
import {
  TRAINING_DISC_CHIP_CLASS,
  TRAINING_DISC_SOLID_TEXT_CLASS,
  resolveScenarioDiscKey,
} from '@/features/training/trainingHubUi';
import { cn, noHyphens } from '@/lib/utils';
import { DIALOG_TITLE } from '@/components/overview/huddleUi';

const DISC_LABEL: Record<string, string> = {
  D: 'Dominant',
  I: 'Influential',
  S: 'Steady',
  C: 'Conscientious',
};

function personaInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

const ORG_SCENARIO_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAssignableHubScenarioId(id: string): boolean {
  return ORG_SCENARIO_ID.test(id);
}

const displayTitle = noHyphens;

export function AdminAssignScenarioDialog({
  scenario,
  open,
  onOpenChange,
  callType,
}: {
  scenario: PlaygroundScenario | null;
  /** Buyer Bots call type the reps should practice. */
  callType?: { id: string; one: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const scenarioId = scenario?.id ?? '';
  const canAssign = Boolean(scenarioId && isAssignableHubScenarioId(scenarioId));
  const discKey = scenario ? resolveScenarioDiscKey(scenario) : null;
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
    queryKey: ['admin-scenario-practice', scenarioId, callType?.id],
    enabled: open && Boolean(scenarioId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioPracticeStatus(scenarioId, callType?.id);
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

  const teamSize = membersQuery.data?.length ?? 0;

  const assignMutation = useMutation({
    mutationFn: async (assigneeIds: string[]) => {
      const res = await patchAdminTrainingScenarioAssignees(scenarioId, assigneeIds, callType?.id);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not assign scenario');
      return res.data.scenario;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['playground-scenarios-hub'] });
      void queryClient.invalidateQueries({ queryKey: ['call-review'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-scenario-practice', scenarioId] });
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right" className="sn-coaching">
        <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-6 py-5 pr-12">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-[12px] font-medium text-[color:var(--blue)]">
              {callType ? `Assign as a ${callType.one.toLowerCase()}` : 'Assign to reps or teams'}
            </p>
            <DialogTitle className={DIALOG_TITLE}>
              {scenario?.title ? displayTitle(scenario.title) : 'Choose teammates'}
            </DialogTitle>
            <DialogDescription className="max-w-md text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Select a team or individual reps to practice this scenario. If a rep already completed it, their score
              shows on the right.
            </DialogDescription>
            {scenario && discKey ? (
              <div className="flex items-center gap-2.5 pt-1">
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full text-sn-xs font-medium',
                    TRAINING_DISC_CHIP_CLASS[discKey],
                  )}
                  aria-hidden
                >
                  {personaInitials(scenario.persona_name)}
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">
                    {scenario.persona_name}
                  </p>
                  <p
                    className={cn(
                      'text-[12px] font-medium',
                      TRAINING_DISC_SOLID_TEXT_CLASS[discKey],
                    )}
                  >
                    {DISC_LABEL[discKey]}
                  </p>
                </div>
              </div>
            ) : null}
          </DialogHeader>
        </div>

        <div className="px-6 py-5">
          {!canAssign ? (
            <div className="rounded-xl bg-[color:var(--s3)] p-4 ring-1 ring-[color:var(--line2)]">
              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                This card isn’t stored in your workspace yet, so it can’t be assigned. Generate
                scenarios from Company Information, then assign those cards.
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
            <p className="mt-3 text-sn-sm text-[color:var(--r)]" role="alert">
              {assignMutation.error instanceof Error
                ? assignMutation.error.message
                : 'Could not assign this scenario'}
            </p>
          ) : null}
        </div>

        <div className="sticky bottom-0 flex flex-col gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sn-xs text-[color:var(--t3)]">
            {canAssign
              ? `${selectedIds.length} selected · ${teamSize} on the team`
              : 'You can generate scenarios from Training Hub'}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={assignMutation.isPending}
              className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-sn-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            >
              Back
            </button>
            {canAssign ? (
              <button
                type="button"
                disabled={selectedIds.length === 0 || assignMutation.isPending}
                onClick={() => assignMutation.mutate(selectedIds)}
                className="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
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
