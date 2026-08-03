'use client';

import { useEffect, useRef } from 'react';
import { useTopLoader } from 'nextjs-toploader';

const DONE_DELAY_MS = 120;

/**
 * Shared start/done counter so multiple callers (splash, session wait, form submit)
 * can overlap without one `done()` canceling another still-active wait.
 */
let activeCallers = 0;

/** Keeps the global top progress bar in sync with a boolean loading flag. */
export function useAppTopLoader(active: boolean) {
  const loader = useTopLoader();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const holdingRef = useRef(false);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const release = () => {
      if (!holdingRef.current) return;
      holdingRef.current = false;
      activeCallers = Math.max(0, activeCallers - 1);
      if (activeCallers === 0) {
        loaderRef.current.done();
      }
    };

    if (active) {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (!holdingRef.current) {
        holdingRef.current = true;
        if (activeCallers === 0) {
          loaderRef.current.start();
        }
        activeCallers += 1;
      }
      return () => {
        // Unmount while still active (e.g. leave login page) — keep bar if others hold it.
        if (doneTimerRef.current) {
          clearTimeout(doneTimerRef.current);
          doneTimerRef.current = null;
        }
        release();
      };
    }

    if (!holdingRef.current) return;

    doneTimerRef.current = setTimeout(() => {
      doneTimerRef.current = null;
      release();
    }, DONE_DELAY_MS);

    return () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, [active]);
}
