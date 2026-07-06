'use client';

import { Loader2 } from 'lucide-react';
import type { PlaygroundScenario } from '@/features/playground/api';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type ScenarioPreviewDialogProps = {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: () => Promise<void>;
  starting: boolean;
};

const DISC_LABEL: Record<string, string> = {
  D: 'Direct',
  I: 'Expressive',
  S: 'Steady',
  C: 'Analytical',
};

function formatDifficulty(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return value;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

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

  const discLabel = scenario.persona_disc_type ? DISC_LABEL[scenario.persona_disc_type] : null;
  const contextLine = scenario.description?.trim() || scenario.situation_brief?.trim() || null;
  const tags = scenario.tags.slice(0, 4);

  const metaParts = [
    scenario.persona_name,
    discLabel,
    durationMin !== null ? `~${durationMin} min` : null,
  ].filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className="gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] sm:max-w-[min(calc(100vw-1.5rem),480px)]"
      >
        <DialogHeader className="space-y-0 px-6 pb-4 pt-6 text-left">
          {scenario.difficulty ? (
            <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
              {formatDifficulty(scenario.difficulty)}
            </p>
          ) : null}

          <DialogTitle className="mt-1.5 text-[1.125rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
            {scenario.title}
          </DialogTitle>

          {metaParts.length > 0 ? (
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">{metaParts.join(' · ')}</p>
          ) : null}
        </DialogHeader>

        <div className="space-y-4 px-6 pb-5">
          {contextLine ? (
            <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">{contextLine}</p>
          ) : null}

          {scenario.opening_line ? (
            <p className="text-[13px] italic leading-relaxed text-[color:var(--t3)]">
              &ldquo;{scenario.opening_line}&rdquo;
            </p>
          ) : null}

          {tags.length > 0 ? (
            <p className="text-[12px] text-[color:var(--t3)]">{tags.join(' · ')}</p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] px-6 py-4 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={starting}
            className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => void onStart()}
            disabled={starting}
            className={cn(
              'inline-flex h-10 min-w-[148px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50',
            )}
          >
            {starting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                Starting…
              </>
            ) : (
              'Start call'
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
