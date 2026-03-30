'use client';

import type { PlaygroundScenario } from '../api';
import { ScenarioCard } from './ScenarioCard';

interface ScenarioGridProps {
  scenarios: PlaygroundScenario[];
  loading: boolean;
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
}

function SkeletonCard() {
  return (
    <div className="bg-card rounded-2xl border border-border shadow-card p-5 animate-pulse">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="h-4 bg-muted rounded w-12" />
      </div>
      <div className="space-y-1.5 mb-3">
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-2/3" />
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="h-5 bg-muted rounded w-20" />
        <div className="h-3 bg-muted rounded w-24" />
      </div>
    </div>
  );
}

export function ScenarioGrid({ scenarios, loading, onSelect }: ScenarioGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  if (scenarios.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {scenarios.map((scenario) => (
        <ScenarioCard
          key={scenario.id}
          scenario={scenario}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
