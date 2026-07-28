'use client';

/**
 * In-lesson chrome for narration / SFX preferences.
 * Playback (speechSynthesis) intentionally not wired in this pass —
 * confirm toggle + store first.
 */

import { cn } from '@/lib/utils';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';

const fontApp = 'var(--font-app)';

export interface NarrationToggleProps {
  className?: string;
}

export function NarrationToggle({ className }: NarrationToggleProps) {
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const soundEffectsEnabled = useHatchLearnerPreferencesStore((s) => s.soundEffectsEnabled);
  const toggleNarration = useHatchLearnerPreferencesStore((s) => s.toggleNarration);
  const toggleSoundEffects = useHatchLearnerPreferencesStore((s) => s.toggleSoundEffects);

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
        label="Sound effects"
        pressed={soundEffectsEnabled}
        onClick={toggleSoundEffects}
      />
    </div>
  );
}

function ToggleChip({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
        pressed
          ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--t1)]'
          : 'border-[color:var(--line2)] text-[color:var(--t2)]',
      )}
    >
      {label}: {pressed ? 'On' : 'Off'}
    </button>
  );
}
