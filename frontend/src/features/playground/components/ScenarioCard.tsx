'use client';

import { useState } from 'react';
import { Clock, Loader2, Zap, Shield, Users, Brain } from 'lucide-react';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type { PlaygroundScenario } from '../api';

interface ScenarioCardProps {
  scenario: PlaygroundScenario;
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
}

const DISC_CONFIG: Record<string, { label: string; color: string; Icon: typeof Zap }> = {
  D: { label: 'Dominant', color: 'text-destructive bg-destructive/10 border-destructive/20', Icon: Zap },
  I: { label: 'Influential', color: 'text-warning bg-warning/10 border-warning/20', Icon: Users },
  S: { label: 'Steady', color: 'text-success bg-success/10 border-success/20', Icon: Shield },
  C: { label: 'Conscientious', color: 'text-accent bg-accent/10 border-accent/20', Icon: Brain },
};

/** Solid capsules (matches AI Practice mocks): easy / medium / hard */
const DIFFICULTY_COLOR: Record<string, string> = {
  easy: 'bg-emerald-600 text-white border-emerald-600',
  medium: 'bg-amber-500 text-white border-amber-500',
  hard: 'bg-red-600 text-white border-red-600',
};

export function ScenarioCard({ scenario, onSelect }: ScenarioCardProps) {
  const [loading, setLoading] = useState(false);

  const discKey = scenario.persona_disc_type;
  const disc =
    discKey && DISC_CONFIG[discKey] ? DISC_CONFIG[discKey] : null;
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
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className={cn(
        WORKSPACE_CARD_CLASS,
        'group relative flex w-full flex-col gap-3 p-5 text-left transition-[border-color,box-shadow,transform] duration-200',
        'shadow-[0_8px_24px_-16px_rgba(0,0,0,0.4)] hover:border-[color:var(--bb)] hover:shadow-[0_12px_32px_-18px_rgba(0,0,0,0.5)]',
        'dark:shadow-[0_8px_24px_-16px_rgba(0,0,0,0.55)] dark:hover:shadow-[0_14px_36px_-20px_rgba(0,0,0,0.65)]',
        'active:translate-y-px disabled:cursor-wait disabled:opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 pr-1 text-[13px] font-semibold leading-snug tracking-[-0.015em] text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]">
          {scenario.title}
        </h3>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize not-italic',
              DIFFICULTY_COLOR[scenario.difficulty] || DIFFICULTY_COLOR.medium,
            )}
          >
            {scenario.difficulty}
          </span>
          {durationMin !== null && (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--t2)] not-italic">
              <Clock className="h-2.5 w-2.5" aria-hidden />
              ~{durationMin} min
            </span>
          )}
        </div>
      </div>

      {scenario.description && (
        <p className="line-clamp-2 text-[11.5px] font-normal leading-relaxed text-[color:var(--t2)]">
          {scenario.description}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between pt-1">
        <div className="flex items-center gap-2">
          {disc && DiscIcon ? (
            <span
              className={cn(
                'flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
                disc.color,
              )}
            >
              <DiscIcon className="h-2.5 w-2.5" />
              {disc.label}
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-bold text-[color:var(--t3)]">
              Curated
            </span>
          )}
        </div>
        <span className="ml-2 truncate text-[11px] font-medium text-[color:var(--t3)]">{scenario.persona_name}</span>
      </div>

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[color:var(--s3)]/85 backdrop-blur-[2px]">
          <Loader2 className="h-5 w-5 animate-spin text-[color:var(--blue)]" />
        </div>
      )}
    </button>
  );
}
