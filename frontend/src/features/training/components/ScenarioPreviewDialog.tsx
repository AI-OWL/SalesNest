'use client';

import { Brain, Clock, Loader2, Shield, Sparkles, Users, Zap } from 'lucide-react';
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

const DISC_CONFIG: Record<string, { label: string; className: string; Icon: typeof Zap }> = {
  D: {
    label: 'Dominant',
    className: 'border-red-500/25 bg-red-500/10 text-red-300',
    Icon: Zap,
  },
  I: {
    label: 'Influential',
    className: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    Icon: Users,
  },
  S: {
    label: 'Steady',
    className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    Icon: Shield,
  },
  C: {
    label: 'Conscientious',
    className: 'border-violet-500/25 bg-violet-500/10 text-violet-300',
    Icon: Brain,
  },
};

function MetaChip({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]',
        className,
      )}
    >
      {children}
    </span>
  );
}

function SectionBlock({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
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

  const isPredefined = scenario.source === 'predefined';
  const discKey = scenario.persona_disc_type;
  const disc = discKey && DISC_CONFIG[discKey] ? DISC_CONFIG[discKey] : null;
  const DiscIcon = disc?.Icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className="gap-0 overflow-hidden rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] sm:max-w-[min(calc(100vw-1.5rem),640px)]"
      >
        <DialogHeader className="space-y-0 border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-6 pb-5 pt-6 text-left">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            {isPredefined ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                <Sparkles className="size-3" aria-hidden />
                Curated
              </span>
            ) : null}
            {scenario.difficulty ? (
              <span className="inline-flex rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                {scenario.difficulty}
              </span>
            ) : null}
          </div>

          <DialogTitle className="mt-3 text-[clamp(1.125rem,2.4vw,1.35rem)] font-bold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
            {scenario.title}
          </DialogTitle>

          <div className="mt-3 flex flex-wrap gap-2">
            <MetaChip>
              <span className="text-[color:var(--t3)]">Persona</span>
              <span className="font-semibold text-[color:var(--t1)]">{scenario.persona_name}</span>
            </MetaChip>
            {durationMin !== null ? (
              <MetaChip>
                <Clock className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                ~{durationMin} min
              </MetaChip>
            ) : null}
            {disc && DiscIcon ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                  disc.className,
                )}
              >
                <DiscIcon className="size-3.5" aria-hidden />
                {disc.label}
              </span>
            ) : null}
          </div>
        </DialogHeader>

        <div className="sn-scrollbar-none max-h-[min(52vh,440px)] space-y-5 overflow-y-auto px-6 py-5">
          {scenario.description ? (
            <SectionBlock label="Summary">
              <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">
                {scenario.description}
              </p>
            </SectionBlock>
          ) : null}

          {scenario.situation_brief ? (
            <SectionBlock label="Situation">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[color:var(--t2)]">
                {scenario.situation_brief}
              </p>
            </SectionBlock>
          ) : null}

          {scenario.opening_line ? (
            <SectionBlock label="Opening beat">
              <div className="relative rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3.5">
                <div
                  className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-[color:var(--blue)]"
                  aria-hidden
                />
                <p className="pl-3 text-[14px] italic leading-relaxed text-[color:var(--t1)]">
                  &ldquo;{scenario.opening_line}&rdquo;
                </p>
              </div>
            </SectionBlock>
          ) : (
            <p className="rounded-[12px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]/50 px-4 py-3 text-[12px] leading-relaxed text-[color:var(--t2)]">
              When you connect, Hatch plays this prospect — use your call direction settings on the practice hub when you start.
            </p>
          )}

          {scenario.tags.length > 0 ? (
            <SectionBlock label="Focus areas">
              <div className="flex flex-wrap gap-1.5">
                {scenario.tags.slice(0, 8).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[11px] font-medium text-[color:var(--t2)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </SectionBlock>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-4 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={starting}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => void onStart()}
            disabled={starting}
            className="inline-flex h-10 min-w-[160px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {starting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                Starting…
              </>
            ) : (
              'Start practice call'
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
