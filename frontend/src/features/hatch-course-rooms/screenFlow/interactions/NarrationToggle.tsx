'use client';

/**
 * In-lesson chrome for narration / pause preferences.
 */

import { cn } from '@/lib/utils';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';

const fontApp = 'var(--font-app)';

export interface NarrationToggleProps {
  className?: string;
}

export function NarrationToggle({ className }: NarrationToggleProps) {
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const narrationPaused = useHatchLearnerPreferencesStore((s) => s.narrationPaused);
  const toggleNarration = useHatchLearnerPreferencesStore((s) => s.toggleNarration);
  const toggleNarrationPaused = useHatchLearnerPreferencesStore((s) => s.toggleNarrationPaused);

  return (
    <div
      className={cn('flex flex-wrap items-center gap-2', className)}
      style={{ fontFamily: fontApp }}
    >
      <ToggleChip
        label="Narration"
        pressed={narrationEnabled}
        onClick={toggleNarration}
      />
      <ToggleChip
        label="Pause"
        pressed={narrationPaused}
        onClick={toggleNarrationPaused}
        disabled={!narrationEnabled}
      />
    </div>
  );
}

function ToggleChip({
  label,
  pressed,
  onClick,
  disabled = false,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        pressed
          ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--t1)]'
          : 'border-[color:var(--line2)] text-[color:var(--t2)]',
      )}
    >
      {label}: {pressed ? 'On' : 'Off'}
    </button>
  );
}
