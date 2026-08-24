'use client';

import type { ReactNode } from 'react';
import {
  Clock,
  Loader2,
  MessageSquareQuote,
  Mic,
  Target,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type { PlaygroundScenario } from '@/features/playground/api';
import type { AdminAssignedScenarioAssignee } from '@/features/hatch-admin/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  TRAINING_DISC_CHIP_CLASS,
  TRAINING_DISC_RING_CLASS,
} from '@/features/training/trainingHubUi';

type ScenarioPreviewDialogProps = {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: () => Promise<void>;
  starting: boolean;
  onAssign?: () => void;
  /** Org scenario assignees; null hides the section (catalog cards). */
  assignees?: AdminAssignedScenarioAssignee[] | null;
};

const DISC_STYLE: Record<
  string,
  { label: string; chip: string; ring: string }
> = {
  D: {
    label: 'Direct',
    chip: TRAINING_DISC_CHIP_CLASS.D,
    ring: TRAINING_DISC_RING_CLASS.D,
  },
  I: {
    label: 'Expressive',
    chip: TRAINING_DISC_CHIP_CLASS.I,
    ring: TRAINING_DISC_RING_CLASS.I,
  },
  S: {
    label: 'Steady',
    chip: TRAINING_DISC_CHIP_CLASS.S,
    ring: TRAINING_DISC_RING_CLASS.S,
  },
  C: {
    label: 'Analytical',
    chip: TRAINING_DISC_CHIP_CLASS.C,
    ring: TRAINING_DISC_RING_CLASS.C,
  },
};

const DIFFICULTY_STYLE: Record<string, string> = {
  easy: cn('bg-emerald-500/12', 'text-emerald-700 dark:text-emerald-400'),
  medium: cn('bg-amber-500/12', 'text-amber-800 dark:text-amber-300'),
  hard: cn('bg-orange-500/12', 'text-orange-700 dark:text-orange-300'),
};

function formatDifficulty(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return value;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function displayTitle(title: string): string {
  return title
    .replace(/\s*[—–-]\s*/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function displayText(value: string): string {
  return value
    .replace(/\s*[—–-]\s*/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function displayTag(tag: string): string {
  return tag
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function buyerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'B') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function assigneeLabel(assignee: AdminAssignedScenarioAssignee): string {
  return assignee.full_name?.trim() || assignee.email?.trim() || 'Teammate';
}

function Panel({
  icon: Icon,
  title,
  accent = 'blue',
  children,
  className,
}: {
  icon: typeof UserRound;
  title: string;
  accent?: 'blue' | 'violet' | 'amber';
  children: ReactNode;
  className?: string;
}) {
  const accentMap = {
    blue: {
      icon: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]',
      shell: 'bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))]',
    },
    violet: {
      icon: 'bg-violet-500/15 text-violet-300',
      shell: 'bg-[color:color-mix(in_oklab,violet_8%,var(--s3))]',
    },
    amber: {
      icon: 'bg-amber-500/15 text-amber-300',
      shell: 'bg-[color:color-mix(in_oklab,amber_8%,var(--s3))]',
    },
  }[accent];

  return (
    <section className={cn('rounded-xl', accentMap.shell, className)}>
      <div className="px-4 py-4">
        <div className="mb-3 flex items-center gap-2.5">
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg',
              accentMap.icon,
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[color:var(--t1)]">
            {title}
          </h3>
        </div>
        {children}
      </div>
    </section>
  );
}

export function ScenarioPreviewDialog({
  scenario,
  open,
  onOpenChange,
  onStart,
  starting,
  onAssign,
  assignees = null,
}: ScenarioPreviewDialogProps) {
  if (!scenario) return null;

  const durationMin =
    typeof scenario.estimated_duration_minutes === 'number' &&
    scenario.estimated_duration_minutes > 0
      ? scenario.estimated_duration_minutes
      : null;

  const discKey = scenario.persona_disc_type?.toUpperCase() ?? '';
  const disc = DISC_STYLE[discKey];
  const difficultyKey = scenario.difficulty?.trim().toLowerCase() ?? 'medium';
  const situation = scenario.situation_brief?.trim() || scenario.description?.trim() || null;
  const situationText = situation ? displayText(situation) : null;
  const openingLine = scenario.opening_line?.trim() ? displayText(scenario.opening_line.trim()) : null;
  const personaName = displayText(scenario.persona_name);
  const tags = scenario.tags.slice(0, 4).map(displayTag);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/60 backdrop-blur-sm"
        className="gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-2xl sm:max-w-[min(calc(100vw-1.5rem),540px)]"
      >
        <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-6 py-5">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Practice preview
            </p>
            <DialogTitle className="text-[1.25rem] font-semibold leading-snug tracking-tight">
              {displayTitle(scenario.title)}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Preview scenario details before starting a voice practice call.
            </DialogDescription>
            <p className="max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
              Check who you are calling and what is happening. Start when you are ready to roleplay by voice.
            </p>
          </DialogHeader>
        </div>

        <div className="sn-scrollbar-none max-h-[min(54vh,460px)] space-y-4 overflow-y-auto px-6 py-5">
          {/* Hero buyer */}
          <div className="rounded-xl bg-[color:var(--s3)] p-4 ring-1 ring-[color:var(--line2)]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
              You will speak with
            </p>
            <div className="mt-3 flex items-start gap-4">
              <div
                className={cn(
                  'flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[15px] font-bold text-[color:var(--blue)] ring-2',
                  disc?.ring ?? 'ring-[color:var(--blue)]/20',
                )}
              >
                {buyerInitials(scenario.persona_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[18px] font-semibold leading-tight text-[color:var(--t1)]">
                  {personaName}
                </p>
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">AI buyer in this practice call</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {disc ? (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                        disc.chip,
                      )}
                    >
                      {disc.label} style
                    </span>
                  ) : null}
                  {scenario.difficulty ? (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                        DIFFICULTY_STYLE[difficultyKey] ?? DIFFICULTY_STYLE.medium,
                      )}
                    >
                      {formatDifficulty(scenario.difficulty)} level
                    </span>
                  ) : null}
                  {durationMin !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--s2)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
                      <Clock className="size-3" aria-hidden />
                      About {durationMin} min
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {assignees !== null ? (
            <Panel icon={UserPlus} title="Assigned to" accent="blue">
              {assignees.length === 0 ? (
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Not assigned to anyone yet. Use Assign to reps below to pick teammates.
                </p>
              ) : (
                <ul className="space-y-2">
                  {assignees.map((assignee) => (
                    <li
                      key={assignee.user_id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[color:var(--s2)]/80 px-3 py-2.5"
                    >
                      <span className="min-w-0 truncate text-[13px] font-medium text-[color:var(--t1)]">
                        {assigneeLabel(assignee)}
                      </span>
                      {assignee.completed ? (
                        <span className="shrink-0 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Completed
                          {assignee.best_score != null ? ` · ${assignee.best_score}` : ''}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] text-[color:var(--t3)]">Not started</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}

          {situationText ? (
            <Panel icon={Target} title="The situation" accent="amber">
              <p className="text-[15px] font-medium leading-relaxed text-[color:var(--t1)]">
                {situationText}
              </p>
            </Panel>
          ) : null}

          {openingLine ? (
            <Panel icon={MessageSquareQuote} title="How they may start" accent="violet">
              <p className="text-[15px] font-medium leading-relaxed text-[color:var(--t1)]">
                &ldquo;{openingLine}&rdquo;
              </p>
              <p className="mt-2 text-[12px] text-[color:var(--t3)]">
                Be ready to respond naturally after they open.
              </p>
            </Panel>
          ) : null}

          <Panel icon={Mic} title="What happens when you start" accent="blue">
            <div className="space-y-2.5">
              <div className="rounded-lg bg-[color:var(--s2)]/80 px-3 py-2.5">
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  <span className="font-semibold text-[color:var(--t1)]">Your role:</span> sales rep on the call
                </p>
              </div>
              <div className="rounded-lg bg-[color:var(--s2)]/80 px-3 py-2.5">
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  <span className="font-semibold text-[color:var(--t1)]">Their role:</span>{' '}
                  {personaName} as the buyer
                </p>
              </div>
              <div className="rounded-lg bg-[color:var(--s2)]/80 px-3 py-2.5">
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  <span className="font-semibold text-[color:var(--t1)]">After the call:</span> feedback and scoring
                </p>
              </div>
            </div>
          </Panel>

          {tags.length > 0 ? (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                Topics in this scenario
              </p>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] px-3 py-1 text-[11px] font-medium text-[color:var(--blue)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s3)]/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          {onAssign ? (
            <button
              type="button"
              onClick={onAssign}
              disabled={starting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[13px] font-semibold text-[color:var(--t1)] shadow-[0_1px_0_rgba(255,255,255,0.04)_inset] transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] hover:text-[color:var(--blue)] disabled:opacity-50 sm:w-auto"
            >
              <UserPlus className="size-4" aria-hidden />
              Assign to reps
            </button>
          ) : (
            <p className="hidden text-[12px] text-[color:var(--t3)] sm:block">
              You can pause or end the call anytime
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={starting}
              className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => void onStart()}
              disabled={starting}
              className="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(79,142,247,0.55)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {starting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Starting call
                </>
              ) : (
                <>
                  <Mic className="size-4" aria-hidden />
                  Start call
                </>
              )}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
