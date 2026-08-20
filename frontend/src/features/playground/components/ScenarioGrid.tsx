'use client';

import type { PlaygroundScenario } from '../api';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { TRAINING_SCENARIO_CARD_CLASS } from '@/features/training/trainingHubUi';
import { cn } from '@/lib/utils';
import { ScenarioCard } from './ScenarioCard';

interface ScenarioGridProps {
  scenarios: PlaygroundScenario[];
  loading: boolean;
  onSelect: (scenario: PlaygroundScenario) => Promise<void>;
  variant?: 'default' | 'soft';
  onAssign?: (scenario: PlaygroundScenario) => void;
  onRemove?: (scenario: PlaygroundScenario) => void;
}

function SkeletonCard({ variant }: { variant: 'default' | 'soft' }) {
  const isSoft = variant === 'soft';

  return (
    <div
      className={cn(
        'animate-pulse p-5',
        isSoft ? TRAINING_SCENARIO_CARD_CLASS : cn(WORKSPACE_CARD_CLASS, 'shadow-sm'),
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="h-4 w-3/4 rounded-md bg-[color:var(--s3)]/80" />
        <div className="h-3 w-10 rounded-md bg-[color:var(--s3)]/80" />
      </div>
      <div className="mb-4 space-y-2">
        <div className="h-3 w-full rounded-md bg-[color:var(--s3)]/60" />
        <div className="h-3 w-2/3 rounded-md bg-[color:var(--s3)]/60" />
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="h-6 w-24 rounded-full bg-[color:var(--s3)]/80" />
        <div className="h-3 w-20 rounded-md bg-[color:var(--s3)]/60" />
      </div>
    </div>
  );
}

export function ScenarioGrid({
  scenarios,
  loading,
  onSelect,
  variant = 'default',
  onAssign,
  onRemove,
}: ScenarioGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} variant={variant} />
        ))}
      </div>
    );
  }

  if (scenarios.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {scenarios.map((scenario) => (
        <ScenarioCard
          key={scenario.id}
          scenario={scenario}
          onSelect={onSelect}
          variant={variant}
          onAssign={onAssign}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}
