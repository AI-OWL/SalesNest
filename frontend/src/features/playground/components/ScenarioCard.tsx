'use client';

import { useState } from 'react';
import { Clock, Loader2, Zap, Shield, Users, Brain } from 'lucide-react';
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
    } catch {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="relative bg-card rounded-2xl border border-border shadow-card p-5 text-left not-italic font-sans
        hover:shadow-card-hover hover:border-primary/30 transition-all duration-150
        active:translate-y-[1px] disabled:opacity-70 disabled:cursor-wait
        flex flex-col gap-3 group w-full"
    >
      {/* Top row: title + meta */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground leading-tight group-hover:text-primary transition-colors not-italic min-w-0 pr-1">
          {scenario.title}
        </h3>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize not-italic ${DIFFICULTY_COLOR[scenario.difficulty] || DIFFICULTY_COLOR.medium}`}
          >
            {scenario.difficulty}
          </span>
          {durationMin !== null && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-border bg-muted/50 text-muted-foreground not-italic">
              <Clock className="w-2.5 h-2.5" aria-hidden />
              ~{durationMin} min
            </span>
          )}
        </div>
      </div>

      {/* Description */}
      {scenario.description && (
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 not-italic font-normal">
          {scenario.description}
        </p>
      )}

      {/* Bottom row: DISC badge + persona name */}
      <div className="flex items-center justify-between mt-auto pt-1">
        <div className="flex items-center gap-2">
          {disc && DiscIcon ? (
            <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${disc.color}`}>
              <DiscIcon className="w-2.5 h-2.5" />
              {disc.label}
            </span>
          ) : (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border border-border bg-muted/40 text-muted-foreground">
              Curated
            </span>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground font-medium truncate ml-2">
          {scenario.persona_name}
        </span>
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 bg-card/80 rounded-2xl flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        </div>
      )}
    </button>
  );
}
