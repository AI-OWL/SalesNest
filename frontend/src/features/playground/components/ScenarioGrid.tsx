'use client';

import type { PlaygroundScenario } from '../api';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { ScenarioCard } from './ScenarioCard';

interface ScenarioGridProps {
  scenarios: PlaygroundScenario[];
  loading: boolean;
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
}

function SkeletonCard() {
  return (
    <div
      className={cn(
        WORKSPACE_CARD_CLASS,
        'p-5 animate-pulse shadow-[0_8px_24px_-16px_rgba(0,0,0,0.4)] dark:shadow-[0_8px_24px_-16px_rgba(0,0,0,0.55)]',
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="h-4 w-3/4 rounded bg-[color:var(--s2)]" />
        <div className="h-4 w-12 rounded bg-[color:var(--s2)]" />
      </div>
      <div className="mb-3 space-y-1.5">
        <div className="h-3 w-full rounded bg-[color:var(--s2)]" />
        <div className="h-3 w-2/3 rounded bg-[color:var(--s2)]" />
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="h-5 w-20 rounded bg-[color:var(--s2)]" />
        <div className="h-3 w-24 rounded bg-[color:var(--s2)]" />
      </div>
    </div>
  );
}

export function ScenarioGrid({ scenarios, loading, onSelect }: ScenarioGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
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
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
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
