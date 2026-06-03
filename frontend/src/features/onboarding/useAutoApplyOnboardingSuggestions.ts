'use client';

import { useEffect, useRef } from 'react';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import {
  applyAllOnboardingAutoFill,
  type OnboardingAutoFillHandlers,
} from '@/features/onboarding/applyOnboardingAutoFill';
import { subscribeOnboardingSuggestionCache } from '@/features/onboarding/onboardingSuggestionCache';

/** Silently pre-fill empty onboarding answers from enrichment + LLM suggestions. */
export function useAutoApplyOnboardingSuggestions(
  context: OnboardingSuggestionContext | null | undefined,
  handlers: OnboardingAutoFillHandlers,
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const touchedRef = useRef(new Set<string>());
  const lastEnrichTokenRef = useRef('');

  useEffect(() => {
    if (!context?.enrichment || typeof context.enrichment !== 'object') return;

    const enrich = context.enrichment as Record<string, unknown>;
    lastEnrichTokenRef.current = JSON.stringify({
      analyzed: enrich.sources_analyzed,
      ai: enrich.ai_analysis,
    });

    const run = () => {
      applyAllOnboardingAutoFill(context, handlersRef.current, touchedRef.current);
    };

    run();
    return subscribeOnboardingSuggestionCache(run);
  }, [context]);
}
