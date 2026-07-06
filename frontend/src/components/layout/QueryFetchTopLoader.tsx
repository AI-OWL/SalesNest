'use client';

import { useEffect, useRef } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { useTopLoader } from 'nextjs-toploader';

const DONE_DELAY_MS = 120;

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
  const activeRef = useRef(false);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pendingInitialFetches > 0) {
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
  }, [pendingInitialFetches]);

  return null;
}
