'use client';

import { Clock, Loader2, Sparkles } from 'lucide-react';
import type { PlaygroundScenario } from '@/features/playground/api';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const DIFFICULTY_COLOR: Record<string, string> = {
  easy: 'bg-emerald-600 text-white border-emerald-600',
  medium: 'bg-amber-500 text-white border-amber-500',
  hard: 'bg-red-600 text-white border-red-600',
};

type ScenarioPreviewDialogProps = {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: () => Promise<void>;
  starting: boolean;
};

export function ScenarioPreviewDialog({
  scenario,
  open,
  onOpenChange,
  onStart,
  starting,
}: ScenarioPreviewDialogProps) {
  if (!scenario) return null;

  const durationMin =
    typeof scenario.estimated_duration_minutes === 'number' && scenario.estimated_duration_minutes > 0
      ? scenario.estimated_duration_minutes
      : null;

  const isPredefined = scenario.source === 'predefined';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/50 backdrop-blur-sm"
        className="max-h-[min(90vh,800px)] max-w-[min(calc(100vw-1.5rem),720px)] overflow-y-auto border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_22px_54px_-28px_rgba(0,0,0,0.72)] sm:max-w-3xl"
      >
        <DialogHeader className="space-y-1 text-left">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="text-lg font-bold leading-snug pr-2">{scenario.title}</DialogTitle>
            <span
              className={cn(
                'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize',
                DIFFICULTY_COLOR[scenario.difficulty] || DIFFICULTY_COLOR.medium
              )}
            >
              {scenario.difficulty}
            </span>
          </div>
          {isPredefined && (
            <p className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[color:var(--blue)] bg-transparent px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              Curated scenario
            </p>
          )}
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {scenario.description && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Summary</p>
              <p className="mt-1 leading-relaxed text-[color:var(--t1)]">{scenario.description}</p>
            </div>
          )}

          {scenario.situation_brief && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Situation</p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[color:var(--t2)]">{scenario.situation_brief}</p>
            </div>
          )}

          {scenario.opening_line ? (
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Opening beat</p>
              <p className="mt-1 text-sm italic leading-relaxed text-[color:var(--t1)]">&ldquo;{scenario.opening_line}&rdquo;</p>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3 py-2 text-xs text-[color:var(--t2)]">
              When you connect, the AI plays this prospect — follow your call direction and difficulty settings below.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-[color:var(--t2)]">
            <span>
              <span className="font-semibold text-[color:var(--t1)]">Persona:</span> {scenario.persona_name}
            </span>
            {durationMin !== null && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden />~{durationMin} min
              </span>
            )}
          </div>

          {scenario.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {scenario.tags.slice(0, 8).map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-[color:var(--blue)] bg-transparent px-2 py-0.5 text-[10px] font-medium text-white"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 border-[color:var(--line2)] bg-[color:var(--s2)] sm:gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={starting}>
            Back
          </Button>
          <Button
            type="button"
            onClick={() => onStart()}
            disabled={starting}
            className="min-w-[140px] bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
          >
            {starting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                Starting…
              </>
            ) : (
              'Start practice call'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
