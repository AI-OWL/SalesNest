'use client';

import { useEffect, useRef } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { useTopLoader } from 'nextjs-toploader';
import { beginAppTopLoader, endAppTopLoader } from '@/lib/appTopLoaderGate';

const DONE_DELAY_MS = 120;
/** Never leave the top bar running forever on a hung request. */
const MAX_HOLD_MS = 12_000;

/**
 * Drives the global NextTopLoader bar during React Query initial fetches
 * (not route changes). Background refetches with cached data are ignored.
 */
export function QueryFetchTopLoader() {
  const loader = useTopLoader();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const pendingInitialFetches = useIsFetching({
    predicate: (query) => {
      if (query.state.fetchStatus !== 'fetching') return false;
      if (query.state.data === undefined) return true;
      return query.state.status === 'pending';
    },
  });
  const holdingRef = useRef(false);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const release = () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (maxHoldTimerRef.current) {
        clearTimeout(maxHoldTimerRef.current);
        maxHoldTimerRef.current = null;
      }
      if (!holdingRef.current) return;
      holdingRef.current = false;
      endAppTopLoader(loaderRef.current);
    };

    if (pendingInitialFetches > 0) {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (!holdingRef.current) {
        holdingRef.current = true;
        beginAppTopLoader(loaderRef.current);
        maxHoldTimerRef.current = setTimeout(release, MAX_HOLD_MS);
      }
      return release;
    }

    if (!holdingRef.current) return;

    doneTimerRef.current = setTimeout(release, DONE_DELAY_MS);
    return () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, [pendingInitialFetches]);

  useEffect(() => {
    return () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (maxHoldTimerRef.current) {
        clearTimeout(maxHoldTimerRef.current);
        maxHoldTimerRef.current = null;
      }
      if (holdingRef.current) {
        holdingRef.current = false;
        endAppTopLoader(loaderRef.current);
      }
    };
  }, []);

  return null;
}
