/**
 * Session-local XP for the tutor-read shell (Objection Handling pilot).
 * Resets when the learner enters a different module; not persisted.
 */

import { create } from 'zustand';

export const TUTOR_CHECKPOINT_XP = 10;

interface TutorSessionXpState {
  moduleId: string | null;
  xp: number;
  ensureModule: (moduleId: string) => void;
  awardCheckpointXp: () => void;
}

export const useTutorSessionXpStore = create<TutorSessionXpState>((set, get) => ({
  moduleId: null,
  xp: 0,
  ensureModule: (moduleId) => {
    if (get().moduleId === moduleId) return;
    set({ moduleId, xp: 0 });
  },
  awardCheckpointXp: () => {
    set((s) => ({ xp: s.xp + TUTOR_CHECKPOINT_XP }));
  },
}));
