'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AdminAssignedScenarioRow } from '@/features/hatch-admin/api';
import type { CoachingQueueRow } from '@/lib/analytics/voiceCoachingQueue';
import {
  assignScenarioToRep,
  createScenarioFromStarterForRep,
} from '@/lib/analytics/voiceCoachingQueue';

type Props = {
  row: CoachingQueueRow | null;
  scenarios: AdminAssignedScenarioRow[];
  starters: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssigned: (scenarioTitle: string) => void;
};

export function VoiceCoachingAssignDialog({
  row,
  scenarios,
  starters,
  open,
  onOpenChange,
  onAssigned,
}: Props) {
  const [mode, setMode] = useState<'existing' | 'create'>('existing');
  const [scenarioId, setScenarioId] = useState('');
  const [starter, setStarter] = useState('');

  useEffect(() => {
    if (!open || !row) return;
    const defaultScenario = row.matchedScenario?.id ?? scenarios[0]?.id ?? '';
    setScenarioId(defaultScenario);
    setStarter(row.recommendedStarter ?? starters[0] ?? '');
    setMode(defaultScenario ? 'existing' : starters.length > 0 ? 'create' : 'existing');
  }, [open, row, scenarios, starters]);

  const selectedScenario = useMemo(
    () => scenarios.find((s) => s.id === scenarioId) ?? null,
    [scenarios, scenarioId],
  );

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!row) throw new Error('No rep selected');
      if (mode === 'create') {
        if (!starter.trim()) throw new Error('Pick a scenario starter');
        const created = await createScenarioFromStarterForRep(starter.trim(), row.userId);
        return created.title;
      }
      if (!scenarioId) throw new Error('Pick a scenario');
      const updated = await assignScenarioToRep(scenarioId, row.userId);
      return updated.title;
    },
    onSuccess: (title) => {
      onAssigned(title);
      onOpenChange(false);
    },
  });

  if (!row) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/60 backdrop-blur-sm"
        className="gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 sm:max-w-[min(calc(100vw-1.5rem),520px)]"
      >
        <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-6 py-5 pr-12">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Assign practice
            </p>
            <DialogTitle className="text-[1.15rem] font-semibold tracking-tight text-[color:var(--t1)]">
              {row.name}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Focus on <span className="font-medium text-[color:var(--t1)]">{row.focusSkill}</span>
              {row.weakestScore != null ? ` (avg ${row.weakestScore})` : ''}. Pick an existing workspace
              scenario or generate one from your Company DNA starters.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="flex gap-2">
            <button
              type="button"
              disabled={scenarios.length === 0}
              onClick={() => setMode('existing')}
              className={`rounded-[10px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                mode === 'existing'
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]'
              } disabled:opacity-40`}
            >
              Existing scenario
            </button>
            <button
              type="button"
              disabled={starters.length === 0}
              onClick={() => setMode('create')}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                mode === 'create'
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]'
              } disabled:opacity-40`}
            >
              <Sparkles className="size-3.5" aria-hidden />
              From DNA starter
            </button>
          </div>

          {mode === 'existing' ? (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                Scenario
              </label>
              {scenarios.length === 0 ? (
                <p className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3 py-3 text-[13px] text-[color:var(--t2)]">
                  No workspace scenarios yet. Use a DNA starter to generate one for this rep.
                </p>
              ) : (
                <Select value={scenarioId} onValueChange={setScenarioId}>
                  <SelectTrigger className="h-10 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)]">
                    <SelectValue placeholder="Choose scenario" />
                  </SelectTrigger>
                  <SelectContent>
                    {scenarios.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {selectedScenario?.description ? (
                <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                  {selectedScenario.description}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                DNA starter
              </label>
              <Select value={starter} onValueChange={setStarter}>
                <SelectTrigger className="h-auto min-h-10 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] py-2">
                  <SelectValue placeholder="Choose starter" />
                </SelectTrigger>
                <SelectContent>
                  {starters.map((s) => (
                    <SelectItem key={s} value={s} className="whitespace-normal">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
                Generates a new Training Hub scenario and assigns it to {row.name}. Takes a few seconds.
              </p>
            </div>
          )}

          {assignMutation.isError ? (
            <p className="text-[13px] text-[color:var(--r)]" role="alert">
              {assignMutation.error instanceof Error
                ? assignMutation.error.message
                : 'Could not assign scenario'}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={assignMutation.isPending}
            className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              assignMutation.isPending ||
              (mode === 'existing' && !scenarioId) ||
              (mode === 'create' && !starter.trim())
            }
            onClick={() => assignMutation.mutate()}
            className="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {assignMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {mode === 'create' ? 'Creating…' : 'Assigning…'}
              </>
            ) : row.alreadyAssigned && mode === 'existing' ? (
              'Update assignment'
            ) : (
              'Assign to rep'
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
