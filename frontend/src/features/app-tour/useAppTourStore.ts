'use client';

import { create } from 'zustand';
import type { AppTourKind } from './types';
import { stepsForTourKind } from './tourSteps';
import { clearAppTourCompleted, markAppTourCompleted } from './tourStorage';

type AppTourState = {
  active: boolean;
  kind: AppTourKind | null;
  stepIndex: number;
  userId: string | null;
  startTour: (opts: { kind: AppTourKind; userId: string; force?: boolean }) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  finishTour: () => void;
  reset: () => void;
};

export const useAppTourStore = create<AppTourState>((set, get) => ({
  active: false,
  kind: null,
  stepIndex: 0,
  userId: null,

  startTour: ({ kind, userId, force }) => {
    if (force) clearAppTourCompleted(userId, kind);
    set({ active: true, kind, stepIndex: 0, userId });
  },

  nextStep: () => {
    const { kind, stepIndex, userId } = get();
    if (!kind || !userId) return;
    const steps = stepsForTourKind(kind);
    if (stepIndex >= steps.length - 1) {
      markAppTourCompleted(userId, kind);
      set({ active: false, kind: null, stepIndex: 0, userId: null });
      return;
    }
    set({ stepIndex: stepIndex + 1 });
  },

  prevStep: () => {
    set((s) => ({ stepIndex: Math.max(0, s.stepIndex - 1) }));
  },

  skipTour: () => {
    const { kind, userId } = get();
    if (kind && userId) markAppTourCompleted(userId, kind);
    set({ active: false, kind: null, stepIndex: 0, userId: null });
  },

  finishTour: () => {
    const { kind, userId } = get();
    if (kind && userId) markAppTourCompleted(userId, kind);
    set({ active: false, kind: null, stepIndex: 0, userId: null });
  },

  reset: () => set({ active: false, kind: null, stepIndex: 0, userId: null }),
}));
