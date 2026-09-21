'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { KNOWLEDGE_CHECK_QUESTION_SECONDS } from './SequentialCheckpointSessionView';

export type LessonTopBarTimer = {
  runId: string;
  seconds: number;
} | null;

type Ctx = {
  timer: LessonTopBarTimer;
  setTimer: (timer: LessonTopBarTimer) => void;
};

const LessonTopBarTimerContext = createContext<Ctx | null>(null);

export function LessonTopBarTimerProvider({ children }: { children: ReactNode }) {
  const [timer, setTimerState] = useState<LessonTopBarTimer>(null);
  const setTimer = useCallback((next: LessonTopBarTimer) => {
    setTimerState(next);
  }, []);
  const value = useMemo(() => ({ timer, setTimer }), [timer, setTimer]);
  return (
    <LessonTopBarTimerContext.Provider value={value}>
      {children}
    </LessonTopBarTimerContext.Provider>
  );
}

export function useLessonTopBarTimer(): LessonTopBarTimer {
  return useContext(LessonTopBarTimerContext)?.timer ?? null;
}

export function useSetLessonTopBarTimer() {
  const ctx = useContext(LessonTopBarTimerContext);
  return ctx?.setTimer ?? ((_: LessonTopBarTimer) => {});
}

export { KNOWLEDGE_CHECK_QUESTION_SECONDS };
