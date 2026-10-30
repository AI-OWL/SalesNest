'use client';

import { useState } from 'react';
import { Clock, Loader2, MoreVertical, Trash2, Zap, Shield, Users, Brain } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  TRAINING_DISC_AVATAR_CLASS,
  TRAINING_DISC_CARD_CLASS,
  TRAINING_DISC_CARD_HOVER_CLASS,
  TRAINING_DISC_CARD_SURFACE_CLASS,
  formatTrainingDifficulty,
  resolveScenarioDiscKey,
  trainingDifficultyDotCount,
  type TrainingDiscKey,
} from '@/features/training/trainingHubUi';
import { cn } from '@/lib/utils';
import type { PlaygroundScenario } from '../api';

interface ScenarioCardProps {
  scenario: PlaygroundScenario;
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
  variant?: 'default' | 'soft';
  onAssign?: (scenario: PlaygroundScenario) => void;
  onRemove?: (scenario: PlaygroundScenario) => void;
}

const DISC_CONFIG: Record<
  TrainingDiscKey,
  { label: string; Icon: typeof Zap }
> = {
  D: { label: 'Dominant', Icon: Zap },
  I: { label: 'Influential', Icon: Users },
  S: { label: 'Steady', Icon: Shield },
  C: { label: 'Conscientious', Icon: Brain },
};

function personaInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function DifficultyDots({ difficulty }: { difficulty: string }) {
  const filled = trainingDifficultyDotCount(difficulty);
  return (
    <span className="inline-flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--training-disc-muted)]">
      <span className="flex items-center gap-0.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              'size-1.5 rounded-full',
              i < filled
                ? 'bg-[color:var(--training-disc-accent)]'
                : 'bg-[color:color-mix(in_oklab,var(--training-disc-accent)_20%,transparent)]',
            )}
          />
        ))}
      </span>
      {formatTrainingDifficulty(difficulty)}
    </span>
  );
}

export function ScenarioCard({
  scenario,
  onSelect,
  variant = 'default',
  onAssign,
  onRemove,
}: ScenarioCardProps) {
  const [loading, setLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const discType = resolveScenarioDiscKey(scenario);
  const disc = DISC_CONFIG[discType];
  const DiscIcon = disc.Icon;

  const durationMin =
    typeof scenario.estimated_duration_minutes === 'number' &&
    scenario.estimated_duration_minutes > 0
      ? scenario.estimated_duration_minutes
      : null;

  const handleClick = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await onSelect(scenario);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        'group relative flex w-full flex-col gap-3 p-5 text-left',
        'rounded-2xl transition-[box-shadow,transform] duration-200',
        TRAINING_DISC_CARD_SURFACE_CLASS,
        TRAINING_DISC_CARD_CLASS[discType],
        TRAINING_DISC_CARD_HOVER_CLASS[discType],
        'active:translate-y-px',
      )}
      data-disc-type={discType}
    >
      {onRemove ? (
        <div className="absolute right-3 top-3 z-10">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border border-[color:var(--line2)]',
                  'bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] text-[color:var(--t1)] shadow-sm backdrop-blur-md',
                  'opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100',
                  menuOpen && 'opacity-100',
                )}
                aria-label="Scenario options"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="z-50 w-40 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)]"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => onRemove(scenario)}
              >
                <Trash2 className="size-3.5" />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}

      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="flex min-h-0 flex-1 flex-col gap-3 bg-transparent text-left disabled:cursor-wait disabled:opacity-70"
      >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full text-sn-sm font-bold',
              TRAINING_DISC_AVATAR_CLASS,
            )}
            aria-hidden
          >
            {personaInitials(scenario.persona_name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
              {scenario.persona_name}
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.06em] text-[color:var(--training-disc-accent)]">
              <DiscIcon className="size-3" aria-hidden />
              {disc.label}
            </span>
          </div>
        </div>

        {scenario.completed ? (
          <span className="inline-flex shrink-0 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--g)]">
            {typeof scenario.best_score === 'number'
              ? `Done · ${Math.round(scenario.best_score)}`
              : 'Already done'}
          </span>
        ) : scenario.source === 'assigned' || (scenario.assignee_count ?? 0) > 0 ? (
          <span className="inline-flex shrink-0 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)]">
            Assigned
          </span>
        ) : null}
      </div>

      <div className="min-w-0">
        <h3
          className={cn(
            'font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] transition-colors',
            'group-hover:text-[color:var(--t1)]',
            variant === 'soft' ? 'text-sn-base' : 'text-sn-sm',
          )}
        >
          {scenario.title
            .replace(/[—–]/g, ' ')
            .replace(/-/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()}
        </h3>
        {scenario.description ? (
          <p
            className={cn(
              'mt-1 line-clamp-2 leading-relaxed text-[color:var(--training-disc-muted)]',
              variant === 'soft' ? 'text-sn-sm' : 'text-sn-xs font-normal',
            )}
          >
            {scenario.description}
          </p>
        ) : null}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[color:color-mix(in_oklab,var(--training-disc-accent)_12%,transparent)] pt-3">
        <DifficultyDots difficulty={scenario.difficulty} />
        {durationMin !== null ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-sn-xs font-medium tabular-nums text-[color:var(--training-disc-muted)]">
            <Clock className="h-3 w-3" aria-hidden />
            ~{durationMin}m
          </span>
        ) : null}
      </div>
      </button>

      {onAssign ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAssign(scenario);
          }}
          className="self-start rounded-lg px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]"
        >
          Assign to reps
        </button>
      ) : null}

      {loading ? (
        <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/25 backdrop-blur-[2px]">
          <Loader2 className="h-5 w-5 animate-spin text-[color:var(--blue)]" />
        </div>
      ) : null}
    </div>
  );
}
