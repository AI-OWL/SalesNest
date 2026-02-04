'use client';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Mic, Target, Clock, User } from 'lucide-react';
import type { CallScenario } from '@/features/hatch-placement/api';

interface PlacementCallSetupProps {
  scenario: CallScenario;
  scenarioIndex: number;
  totalScenarios: number;
  loading: boolean;
  onStart: () => void;
  className?: string;
}

export function PlacementCallSetup({
  scenario,
  scenarioIndex,
  totalScenarios,
  loading,
  onStart,
  className,
}: PlacementCallSetupProps) {
  const persona = scenario.persona_config;
  const durationMin = Math.round(scenario.duration_seconds / 60);

  return (
    <div className={cn('max-w-2xl mx-auto space-y-6', className)}>
      {/* Header */}
      <div className="text-center space-y-2">
        <Badge variant="outline">
          Call {scenarioIndex + 1} of {totalScenarios}
        </Badge>
        <h2 className="text-2xl font-bold text-foreground">{scenario.title}</h2>
        <p className="text-muted-foreground">{scenario.description}</p>
      </div>

      {/* Scenario details */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        {/* Persona info */}
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <User className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-foreground">{persona.name}</p>
            <p className="text-sm text-muted-foreground">
              {persona.role} at {persona.company}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {persona.personality}
            </p>
          </div>
        </div>

        <div className="h-px bg-border" />

        {/* Objectives */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">
              Objectives
            </span>
          </div>
          <ul className="space-y-2">
            {scenario.objectives.map((obj, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                {obj}
              </li>
            ))}
          </ul>
        </div>

        <div className="h-px bg-border" />

        {/* Duration */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="w-4 h-4" />
          <span>Estimated duration: {durationMin} minutes</span>
        </div>
      </div>

      {/* Start button */}
      <div className="flex justify-center">
        <Button size="lg" onClick={onStart} disabled={loading}>
          {loading ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Mic className="w-4 h-4 mr-2" />
          )}
          {loading ? 'Preparing call...' : 'Start Call'}
        </Button>
      </div>
    </div>
  );
}
