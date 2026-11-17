/**
 * Session score + XP for a Hatch module.
 * Correct: score and XP go up. Wrong: XP goes down, score does not.
 * Resets when the learner enters a different module; not persisted.
 */

import { create } from 'zustand';

export const TUTOR_CHECKPOINT_XP = 10;
export const SCORE_CORRECT = 10;
export const XP_CORRECT = 10;
export const XP_WRONG = 5;
export const XP_COMBO_BONUS = 2;
export const COMBO_STREAK_AT = 3;
/** Aligns with server MODULE_PRACTICE_PASSING_SCORE / micro-check target (80%). */
export const PRACTICE_PASS_PERCENT = 80;

export type XpToastKind = 'xp' | 'combo' | 'miss';

export type XpToast = {
  id: number;
  kind: XpToastKind;
  label: string;
  scoreDelta?: number;
  xpDelta?: number;
};

interface TutorSessionXpState {
  moduleId: string | null;
  xp: number;
  score: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  toast: XpToast | null;
  toastSeq: number;
  ensureModule: (moduleId: string) => void;
  awardCheckpointXp: () => void;
  awardCorrect: () => void;
  recordWrong: () => void;
  resetStats: () => void;
  clearToast: () => void;
}

function blankStats() {
  return {
    xp: 0,
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    toast: null as XpToast | null,
  };
}

export function sessionAccuracyPercent(correct: number, wrong: number): number | null {
  const total = correct + wrong;
  if (total <= 0) return null;
  return Math.round((correct / total) * 100);
}

export function practiceMeetsMinimum(correct: number, wrong: number): boolean {
  const acc = sessionAccuracyPercent(correct, wrong);
  if (acc === null) return true;
  return acc >= PRACTICE_PASS_PERCENT;
}

export const useTutorSessionXpStore = create<TutorSessionXpState>((set, get) => ({
  moduleId: null,
  ...blankStats(),
  toastSeq: 0,
  ensureModule: (moduleId) => {
    if (get().moduleId === moduleId) return;
    set({ moduleId, ...blankStats() });
  },
  awardCheckpointXp: () => {
    get().awardCorrect();
  },
  awardCorrect: () => {
    const nextStreak = get().streak + 1;
    const combo = nextStreak >= COMBO_STREAK_AT;
    const gained = XP_CORRECT + (combo ? XP_COMBO_BONUS : 0);
    const toastSeq = get().toastSeq + 1;
    set((s) => ({
      xp: s.xp + gained,
      score: s.score + SCORE_CORRECT,
      correctCount: s.correctCount + 1,
      streak: nextStreak,
      toastSeq,
      toast: {
        id: toastSeq,
        kind: combo ? 'combo' : 'xp',
        scoreDelta: SCORE_CORRECT,
        xpDelta: gained,
        label: combo
          ? `+${SCORE_CORRECT} score  +${gained} XP`
          : `+${SCORE_CORRECT}  +${gained} XP`,
      },
    }));
  },
  recordWrong: () => {
    const toastSeq = get().toastSeq + 1;
    const lost = Math.min(XP_WRONG, get().xp);
    set((s) => ({
      xp: Math.max(0, s.xp - XP_WRONG),
      wrongCount: s.wrongCount + 1,
      streak: 0,
      toastSeq,
      toast: {
        id: toastSeq,
        kind: 'miss',
        xpDelta: lost > 0 ? -lost : 0,
        label: lost > 0 ? `−${lost} XP` : 'Miss',
      },
    }));
  },
  resetStats: () => {
    set({ ...blankStats() });
  },
  clearToast: () => set({ toast: null }),
}));
