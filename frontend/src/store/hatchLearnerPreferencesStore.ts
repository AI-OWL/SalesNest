/**
 * Hatch learner UI preferences (narration / SFX).
 * Persisted to localStorage; decoupled from hatchCourseRoomsStore.
 *
 * Narration default ON (Brilliant-style). Persist version 1 migrates the
 * original v0 default (Off) so stale localStorage does not keep Narration Off.
 * TutorReadShell wires playback via window.speechSynthesis when enabled.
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
      narrationEnabled: true,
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
      /**
       * v0 shipped narrationEnabled: false before product default flipped to On.
       * One-time migrate so persisted Off from that default does not stick forever.
       * Learners who want Off can toggle again after this bump.
       */
      version: 1,
      migrate: (persisted, version) => {
        const prev = (persisted ?? {}) as Partial<HatchLearnerPreferencesState>;
        if (version < 1) {
          return {
            narrationEnabled: true,
            soundEffectsEnabled: prev.soundEffectsEnabled ?? false,
          };
        }
        return {
          narrationEnabled: prev.narrationEnabled ?? true,
          soundEffectsEnabled: prev.soundEffectsEnabled ?? false,
        };
      },
      partialize: (s) => ({
        narrationEnabled: s.narrationEnabled,
        soundEffectsEnabled: s.soundEffectsEnabled,
      }),
    },
  ),
);
