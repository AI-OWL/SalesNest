'use client';

import { useEffect, useRef } from 'react';
import {
  acquireAppTopLoaderHold,
  ensureNProgressHoldPatch,
  releaseAppTopLoaderHold,
} from '@/lib/topLoader/appTopLoaderHold';

/** Delay release so shell loading can hand off to page data hold without a done→restart flash. */
const DONE_DELAY_MS = 180;

/**
 * Keeps the global top progress bar in sync with a boolean loading flag.
 * Uses a shared hold so NextTopLoader's route-commit `done()` cannot flash-clear
 * the bar while a page wait is still active.
 */
export function useAppTopLoader(active: boolean) {
  const holdingRef = useRef(false);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    ensureNProgressHoldPatch();

    const clearDoneTimer = () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };

    const release = () => {
      if (!holdingRef.current) return;
      holdingRef.current = false;
      releaseAppTopLoaderHold();
    };

    const scheduleRelease = () => {
      clearDoneTimer();
      doneTimerRef.current = setTimeout(() => {
        doneTimerRef.current = null;
        release();
      }, DONE_DELAY_MS);
    };

    if (active) {
      clearDoneTimer();
      if (!holdingRef.current) {
        holdingRef.current = true;
        acquireAppTopLoaderHold();
      }
      return () => {
        scheduleRelease();
      };
    }

    if (holdingRef.current) {
      scheduleRelease();
    }

    return () => {
      clearDoneTimer();
      release();
    };
  }, [active]);
}
