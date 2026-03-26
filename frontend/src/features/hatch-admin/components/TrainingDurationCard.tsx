'use client';

import { Check, Zap, Clock, Mountain } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TrainingDurationCardProps {
  duration: 'fast_track' | 'standard' | 'deep_ramp';
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

const DURATION_CONFIG = {
  fast_track: {
    label: 'Fast Track',
    description: '2-3 days of intensive training',
    icon: Zap,
  },
  standard: {
    label: 'Standard',
    description: '1 week of balanced training',
    icon: Clock,
  },
  deep_ramp: {
    label: 'Deep Ramp',
    description: '2-3 weeks of comprehensive training',
    icon: Mountain,
  },
};

export function TrainingDurationCard({
  duration,
  selected,
  onSelect,
  className,
}: TrainingDurationCardProps) {
  const config = DURATION_CONFIG[duration];
  const Icon = config.icon;

  return (
    <button
      onClick={onSelect}
      className={cn(
        'relative flex flex-col items-center gap-3 p-6 rounded-xl border-2 transition-all',
        selected
          ? 'border-primary bg-primary/5 shadow-glow'
          : 'border-border hover:border-primary/50 bg-card',
        className,
      )}
    >
      {selected && (
        <div className="absolute top-3 right-3">
          <Check className="w-5 h-5 text-primary" />
        </div>
      )}
      <div
        className={cn(
          'w-12 h-12 rounded-full flex items-center justify-center',
          selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="w-6 h-6" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground">{config.label}</h3>
        <p className="text-sm text-muted-foreground mt-1">{config.description}</p>
      </div>
    </button>
  );
}
