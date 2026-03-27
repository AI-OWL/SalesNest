'use client';

import { useState } from 'react';
import { Loader2, Zap, Shield, Users, Brain } from 'lucide-react';
import type { PlaygroundScenario } from '../api';

interface ScenarioCardProps {
  scenario: PlaygroundScenario;
  onSelect: (scenarioId: string) => Promise<void>;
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

  const disc = DISC_CONFIG[scenario.persona_disc_type || 'D'] || DISC_CONFIG.D;
  const DiscIcon = disc.Icon;

  const handleClick = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await onSelect(scenario.id);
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
      {/* Top row: title + difficulty */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground leading-tight group-hover:text-primary transition-colors not-italic">
          {scenario.title}
        </h3>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 capitalize not-italic ${DIFFICULTY_COLOR[scenario.difficulty] || DIFFICULTY_COLOR.medium}`}>
          {scenario.difficulty}
        </span>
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
          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${disc.color}`}>
            <DiscIcon className="w-2.5 h-2.5" />
            {disc.label}
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground font-medium truncate ml-2">
          {scenario.persona_name}
        </span>
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 bg-card/80 rounded-2xl flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-primary animate-spin" />
        </div>
      )}
    </button>
  );
}
