/**
 * Hatch learner UI preferences (narration / SFX).
 * Persisted to localStorage; decoupled from hatchCourseRoomsStore.
 *
 * Narration playback (speechSynthesis) is intentionally not wired yet —
 * toggle + store only for this pass.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface HatchLearnerPreferencesState {
  narrationEnabled: boolean;
  soundEffectsEnabled: boolean;
  setNarrationEnabled: (enabled: boolean) => void;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  toggleNarration: () => void;
  toggleSoundEffects: () => void;
}

export const useHatchLearnerPreferencesStore = create<HatchLearnerPreferencesState>()(
  persist(
    (set) => ({
      narrationEnabled: false,
      soundEffectsEnabled: false,
      setNarrationEnabled: (enabled) => set({ narrationEnabled: enabled }),
      setSoundEffectsEnabled: (enabled) => set({ soundEffectsEnabled: enabled }),
      toggleNarration: () =>
        set((s) => ({ narrationEnabled: !s.narrationEnabled })),
      toggleSoundEffects: () =>
        set((s) => ({ soundEffectsEnabled: !s.soundEffectsEnabled })),
    }),
    {
      name: 'hatch-learner-preferences',
      partialize: (s) => ({
        narrationEnabled: s.narrationEnabled,
        soundEffectsEnabled: s.soundEffectsEnabled,
      }),
    },
  ),
);
