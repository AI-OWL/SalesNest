import { create } from 'zustand';
import type { AnswerResult, PracticeQuestion, PracticeSession } from '@/features/adaptive-review/api';

type Feedback = Pick<AnswerResult, 'correct' | 'score' | 'explanation' | 'feedback' | 'lesson_deep_link'>;

interface PracticeSessionState {
  session: PracticeSession | null;
  index: number;
  hintUsed: boolean;
  startedAtMs: number;
  feedback: Feedback | null;
  setSession: (session: PracticeSession) => void;
  appendQuestion: (q: PracticeQuestion) => void;
  setFeedback: (f: Feedback | null) => void;
  setHintUsed: (v: boolean) => void;
  advance: () => void;
  reset: () => void;
  current: () => PracticeQuestion | null;
}

export const usePracticeSessionStore = create<PracticeSessionState>((set, get) => ({
  session: null,
  index: 0,
  hintUsed: false,
  startedAtMs: Date.now(),
  feedback: null,
  setSession: (session) =>
    set({
      session,
      index: 0,
      hintUsed: false,
      startedAtMs: Date.now(),
      feedback: null,
    }),
  appendQuestion: (q) =>
    set((s) => {
      if (!s.session) return s;
      const exists = s.session.questions.some((x) => x.id === q.id);
      if (exists) return s;
      return {
        session: { ...s.session, questions: [...s.session.questions, q], total: s.session.total + 1 },
      };
    }),
  setFeedback: (feedback) => set({ feedback }),
  setHintUsed: (hintUsed) => set({ hintUsed }),
  advance: () =>
    set((s) => ({
      index: s.index + 1,
      hintUsed: false,
      feedback: null,
      startedAtMs: Date.now(),
    })),
  reset: () =>
    set({
      session: null,
      index: 0,
      hintUsed: false,
      feedback: null,
      startedAtMs: Date.now(),
    }),
  current: () => {
    const s = get();
    if (!s.session) return null;
    return s.session.questions[s.index] ?? null;
  },
}));
