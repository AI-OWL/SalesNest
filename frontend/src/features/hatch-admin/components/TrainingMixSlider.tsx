'use client';

import { cn } from '@/lib/utils';

interface TrainingMix {
  reading: number;
  ai_calls: number;
  quizzes: number;
}

interface TrainingMixSliderProps {
  value: TrainingMix;
  onChange: (value: TrainingMix) => void;
  minAiCalls?: number;
  className?: string;
}

const LABELS: Record<keyof TrainingMix, string> = {
  reading: 'Reading',
  ai_calls: 'AI Calls',
  quizzes: 'Quizzes',
};

const COLORS: Record<keyof TrainingMix, string> = {
  reading: 'bg-primary',
  ai_calls: 'bg-accent',
  quizzes: 'bg-secondary',
};

export function TrainingMixSlider({
  value,
  onChange,
  minAiCalls = 30,
  className,
}: TrainingMixSliderProps) {
  const keys: (keyof TrainingMix)[] = ['reading', 'ai_calls', 'quizzes'];

  const handleChange = (key: keyof TrainingMix, newVal: number) => {
    // Clamp the new value
    const min = key === 'ai_calls' ? minAiCalls : 0;
    const clamped = Math.max(min, Math.min(100, newVal));

    // Calculate how much to distribute to others
    const otherKeys = keys.filter((k) => k !== key);
    const remaining = 100 - clamped;
    const currentOtherTotal = otherKeys.reduce((sum, k) => sum + value[k], 0);

    const updated = { ...value, [key]: clamped };

    if (currentOtherTotal === 0) {
      // Split evenly
      const each = Math.floor(remaining / otherKeys.length);
      otherKeys.forEach((k, i) => {
        updated[k] = i === otherKeys.length - 1 ? remaining - each * (otherKeys.length - 1) : each;
      });
    } else {
      // Distribute proportionally
      let distributed = 0;
      otherKeys.forEach((k, i) => {
        if (i === otherKeys.length - 1) {
          updated[k] = remaining - distributed;
        } else {
          const proportion = value[k] / currentOtherTotal;
          const newOtherVal = Math.round(remaining * proportion);
          // Enforce ai_calls minimum
          const otherMin = k === 'ai_calls' ? minAiCalls : 0;
          updated[k] = Math.max(otherMin, newOtherVal);
          distributed += updated[k];
        }
      });
    }

    // Final safety: ensure ai_calls >= minAiCalls
    if (updated.ai_calls < minAiCalls) {
      const diff = minAiCalls - updated.ai_calls;
      updated.ai_calls = minAiCalls;
      // Take from the largest other
      const largest = otherKeys
        .filter((k) => k !== 'ai_calls')
        .sort((a, b) => updated[b] - updated[a])[0];
      if (largest) {
        updated[largest] = Math.max(0, updated[largest] - diff);
      }
    }

    onChange(updated);
  };

  return (
    <div className={cn('space-y-4', className)}>
      {keys.map((key) => (
        <div key={key} className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground">
              {LABELS[key]}
            </label>
            <span className="text-sm font-semibold text-foreground">
              {value[key]}%
            </span>
          </div>
          <input
            type="range"
            min={key === 'ai_calls' ? minAiCalls : 0}
            max={100}
            value={value[key]}
            onChange={(e) => handleChange(key, parseInt(e.target.value))}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-muted accent-primary"
          />
        </div>
      ))}

      {/* Visual bar */}
      <div className="flex h-3 rounded-full overflow-hidden">
        {keys.map((key) => (
          <div
            key={key}
            className={cn('transition-all duration-300', COLORS[key])}
            style={{ width: `${value[key]}%` }}
          />
        ))}
      </div>

      <div className="flex justify-between text-xs text-muted-foreground">
        {keys.map((key) => (
          <span key={key} className="flex items-center gap-1">
            <span className={cn('w-2 h-2 rounded-full', COLORS[key])} />
            {LABELS[key]}
          </span>
        ))}
      </div>
    </div>
  );
}
