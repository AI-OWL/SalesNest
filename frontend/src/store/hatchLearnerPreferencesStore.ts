/**
 * Hatch learner UI preferences (narration / pause).
 * Persisted to localStorage; decoupled from hatchCourseRoomsStore.
 *
 * Narration default ON (Brilliant-style). Persist version 1 migrates the
 * original v0 default (Off) so stale localStorage does not keep Narration Off.
 * Pause is session-only (not persisted) so a refresh always resumes voice.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setCoachSpeechPaused } from '@/features/hatch-course-rooms/screenFlow/tutorShell/coach/speakBeats';
import { setSandboxSpeechPaused } from '@/features/lesson-voice-sandbox/sandboxSpeakBeats';

function applySpeechPaused(paused: boolean) {
  setCoachSpeechPaused(paused);
  setSandboxSpeechPaused(paused);
}

export interface HatchLearnerPreferencesState {
  narrationEnabled: boolean;
  /** When true, coach voice explanation is paused (in-progress beat held). */
  narrationPaused: boolean;
  /** @deprecated Kept for persisted-key compat; unused in UI. */
  soundEffectsEnabled: boolean;
  setNarrationEnabled: (enabled: boolean) => void;
  setNarrationPaused: (paused: boolean) => void;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  toggleNarration: () => void;
  toggleNarrationPaused: () => void;
  toggleSoundEffects: () => void;
}

export const useHatchLearnerPreferencesStore = create<HatchLearnerPreferencesState>()(
  persist(
    (set, get) => ({
      narrationEnabled: true,
      narrationPaused: false,
      soundEffectsEnabled: false,
      setNarrationEnabled: (enabled) => {
        if (!enabled) {
          applySpeechPaused(false);
          set({ narrationEnabled: false, narrationPaused: false });
          return;
        }
        set({ narrationEnabled: enabled });
      },
      setNarrationPaused: (paused) => {
        if (!get().narrationEnabled && paused) return;
        set({ narrationPaused: paused });
        applySpeechPaused(paused);
      },
      setSoundEffectsEnabled: (enabled) => set({ soundEffectsEnabled: enabled }),
      toggleNarration: () => {
        const next = !get().narrationEnabled;
        if (!next) {
          applySpeechPaused(false);
          set({ narrationEnabled: false, narrationPaused: false });
          return;
        }
        set({ narrationEnabled: true });
      },
      toggleNarrationPaused: () => {
        const { narrationEnabled, narrationPaused } = get();
        if (!narrationEnabled) return;
        const next = !narrationPaused;
        set({ narrationPaused: next });
        applySpeechPaused(next);
      },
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
      onRehydrateStorage: () => (state) => {
        // Pause never persists — clear soft-pause flag on load.
        if (state) {
          state.narrationPaused = false;
          applySpeechPaused(false);
        }
      },
    },
  ),
);
