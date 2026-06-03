'use client';

import { useEffect, useRef } from 'react';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { prefetchOnboardingSuggestions } from '@/features/onboarding/onboardingSuggestionCache';
import { isOnboardingEnrichmentReady } from '@/features/onboarding/onboardingEnrichmentReady';

/** Prefetch suggestions when enrichment is ready; re-warm as user answers build context. */
export function usePrefetchOnboardingSuggestions(context: OnboardingSuggestionContext | null | undefined) {
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOnboardingEnrichmentReady(context?.enrichment)) return;

    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      prefetchOnboardingSuggestions(context!);
    }, 500);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [context]);
}
