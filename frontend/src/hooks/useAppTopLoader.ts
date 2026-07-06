'use client';

import { useEffect, useRef } from 'react';
import { useTopLoader } from 'nextjs-toploader';

const DONE_DELAY_MS = 120;

/** Keeps the global top progress bar in sync with a boolean loading flag. */
export function useAppTopLoader(active: boolean) {
  const loader = useTopLoader();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const activeRef = useRef(false);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (active) {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (!activeRef.current) {
        activeRef.current = true;
        loaderRef.current.start();
      }
      return;
    }

    if (!activeRef.current) return;

    doneTimerRef.current = setTimeout(() => {
      activeRef.current = false;
      loaderRef.current.done();
      doneTimerRef.current = null;
    }, DONE_DELAY_MS);

    return () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, [active]);
}
