'use client';

import { useState } from 'react';
import { Clock, Loader2, MoreVertical, Trash2, Zap, Shield, Users, Brain } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import {
  TRAINING_SCENARIO_CARD_CLASS,
  TRAINING_SCENARIO_CARD_HOVER_CLASS,
  TRAINING_DISC_CHIP_CLASS,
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
  string,
  { label: string; chipClass: string; Icon: typeof Zap }
> = {
  D: {
    label: 'Dominant',
    chipClass: TRAINING_DISC_CHIP_CLASS.D,
    Icon: Zap,
  },
  I: {
    label: 'Influential',
    chipClass: TRAINING_DISC_CHIP_CLASS.I,
    Icon: Users,
  },
  S: {
    label: 'Steady',
    chipClass: TRAINING_DISC_CHIP_CLASS.S,
    Icon: Shield,
  },
  C: {
    label: 'Conscientious',
    chipClass: TRAINING_DISC_CHIP_CLASS.C,
    Icon: Brain,
  },
};

export function ScenarioCard({
  scenario,
  onSelect,
  variant = 'default',
  onAssign,
  onRemove,
}: ScenarioCardProps) {
  const [loading, setLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isSoft = variant === 'soft';

  const discKey = scenario.persona_disc_type?.toUpperCase() ?? '';
  const disc = discKey && DISC_CONFIG[discKey] ? DISC_CONFIG[discKey] : null;
  const DiscIcon = disc?.Icon;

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
        isSoft
          ? cn(TRAINING_SCENARIO_CARD_CLASS, TRAINING_SCENARIO_CARD_HOVER_CLASS)
          : cn(
              WORKSPACE_CARD_CLASS,
              'shadow-[0_8px_24px_-16px_rgba(0,0,0,0.4)] hover:border-[color:var(--bb)] hover:shadow-[0_12px_32px_-18px_rgba(0,0,0,0.5)]',
              'dark:shadow-[0_8px_24px_-16px_rgba(0,0,0,0.55)] dark:hover:shadow-[0_14px_36px_-20px_rgba(0,0,0,0.65)]',
            ),
      )}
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
        className="flex min-h-0 flex-1 flex-col gap-3 text-left disabled:cursor-wait disabled:opacity-70"
      >
      <div className="flex items-start justify-between gap-3">
        <h3
          className={cn(
            'min-w-0 flex-1 font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]',
            isSoft ? 'text-[14px]' : 'text-[13px]',
          )}
        >
          {scenario.title
            .replace(/[—–]/g, ' ')
            .replace(/-/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()}
        </h3>
        {scenario.completed ? (
          <span className="inline-flex shrink-0 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--g)]">
            {typeof scenario.best_score === 'number'
              ? `Done · ${Math.round(scenario.best_score)}`
              : 'Already done'}
          </span>
        ) : durationMin !== null ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums text-[color:var(--t3)]">
            <Clock className="h-3 w-3" aria-hidden />
            ~{durationMin}m
          </span>
        ) : scenario.source === 'assigned' || (scenario.assignee_count ?? 0) > 0 ? (
          <span className="inline-flex shrink-0 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
            Assigned
          </span>
        ) : null}
      </div>

      {scenario.description ? (
        <p
          className={cn(
            'line-clamp-2 leading-relaxed text-[color:var(--t2)]',
            isSoft ? 'text-[13px]' : 'text-[11.5px] font-normal',
          )}
        >
          {scenario.description}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        {disc && DiscIcon ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold',
              disc.chipClass,
            )}
          >
            <DiscIcon className="h-3 w-3" aria-hidden />
            {disc.label}
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[10px] font-semibold text-[color:var(--t3)]">
            Curated
          </span>
        )}
        <span className="truncate text-[12px] font-medium text-[color:var(--t3)]">
          {scenario.persona_name}
        </span>
      </div>
      </button>

      {onAssign ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAssign(scenario);
          }}
          className="self-start rounded-lg px-2.5 py-1 text-[12px] font-semibold text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]"
        >
          Assign to reps
        </button>
      ) : null}

      {loading ? (
        <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[color:var(--s2)]/90 backdrop-blur-[2px]">
          <Loader2 className="h-5 w-5 animate-spin text-[color:var(--blue)]" />
        </div>
      ) : null}
    </div>
  );
}
