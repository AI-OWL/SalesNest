'use client';

import { useEffect, useRef, useState } from 'react';
import { nextToggle, type ToggleState } from '@/features/deal-feed/model';

/**
 * Flips at once, calls the server, and flips back if the call fails.
 * Server values replace local state only when they change and nothing is in flight,
 * so a refetch cannot undo a click that is still saving.
 */
export function useOptimisticToggle({
  active,
  count,
  run,
  onSaved,
  failedMessage,
}: {
  active: boolean;
  count: number;
  run: (nextActive: boolean) => Promise<unknown>;
  onSaved?: () => void;
  failedMessage: string;
}) {
  const [state, setState] = useState<ToggleState>({ active, count });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!inFlight.current) setState({ active, count });
  }, [active, count]);

  async function toggle() {
    if (inFlight.current) return;
    const previous = state;
    const next = nextToggle(previous);
    inFlight.current = true;
    setPending(true);
    setError(null);
    setState(next);
    try {
      await run(next.active);
      onSaved?.();
    } catch (err) {
      setState(previous);
      setError(err instanceof Error && err.message ? err.message : failedMessage);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { ...state, pending, error, toggle };
}
