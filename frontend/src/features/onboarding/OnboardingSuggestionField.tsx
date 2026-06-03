'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  onbChoiceChip,
  onbChoiceChipInactive,
  onbPrefillBadge,
  onbQuizInputCls,
} from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingExpandableTextField } from '@/features/onboarding/OnboardingExpandableTextField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { heuristicOnboardingSuggestions } from '@/features/onboarding/heuristicOnboardingSuggestions';
import {
  ensureOnboardingSuggestionCached,
  getCachedOnboardingSuggestions,
  subscribeOnboardingSuggestionCache,
} from '@/features/onboarding/onboardingSuggestionCache';
import { pickBestSuggestion } from '@/features/onboarding/onboardingSuggestionUtils';
import { isOnboardingEnrichmentReady } from '@/features/onboarding/onboardingEnrichmentReady';

const CHIP_MAX_LEN = 64;

function isChipSuggestion(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t.length <= CHIP_MAX_LEN && !t.includes('\n');
}

type Props = {
  stepKey: string;
  questionKey: string;
  context: OnboardingSuggestionContext;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  multiline?: boolean;
  className?: string;
  attachControl?: React.ReactNode;
  disabled?: boolean;
  autoApplyFirst?: boolean;
  expandTitle?: string;
  expandDescription?: string;
};

export function OnboardingSuggestionField({
  stepKey,
  questionKey,
  context,
  value,
  onChange,
  placeholder,
  rows = 5,
  multiline = true,
  className,
  attachControl,
  disabled,
  autoApplyFirst = true,
  expandTitle = 'Edit answer',
  expandDescription,
}: Props) {
  const [suggestions, setSuggestions] = useState<string[]>(() => {
    const cached = getCachedOnboardingSuggestions(stepKey, questionKey);
    if (cached?.suggestions.length) return cached.suggestions;
    return heuristicOnboardingSuggestions(stepKey, questionKey, context);
  });
  const [alternatesOpen, setAlternatesOpen] = useState(false);
  const touchedRef = useRef(false);
  const lastAutoAppliedRef = useRef<string | null>(null);
  const fetchGen = useRef(0);
  const contextRef = useRef(context);
  contextRef.current = context;

  const enrichReady = isOnboardingEnrichmentReady(context.enrichment);
  const filled = Boolean(value.trim());
  const useExpandable =
    multiline || value.trim().length > 80 || questionKey.endsWith('_detail') || questionKey.includes('description');

  useEffect(() => {
    touchedRef.current = false;
    lastAutoAppliedRef.current = null;
    setAlternatesOpen(false);
  }, [stepKey, questionKey]);

  useEffect(() => {
    const ctx = contextRef.current;
    const applyEntry = (entry: { suggestions: string[]; hint: string | null }) => {
      if (entry.suggestions.length) setSuggestions(entry.suggestions);
    };

    const refreshFromCacheOrHeuristic = () => {
      const hit = getCachedOnboardingSuggestions(stepKey, questionKey);
      if (hit?.suggestions.length) {
        applyEntry(hit);
        return;
      }
      const instant = heuristicOnboardingSuggestions(stepKey, questionKey, ctx);
      if (instant.length) setSuggestions(instant);
    };

    refreshFromCacheOrHeuristic();

    if (!enrichReady) {
      return subscribeOnboardingSuggestionCache(refreshFromCacheOrHeuristic);
    }

    const gen = ++fetchGen.current;
    void ensureOnboardingSuggestionCached(stepKey, questionKey, ctx).then((entry) => {
      if (gen !== fetchGen.current) return;
      if (entry.suggestions.length) applyEntry(entry);
      else refreshFromCacheOrHeuristic();
    });

    return subscribeOnboardingSuggestionCache(refreshFromCacheOrHeuristic);
  }, [stepKey, questionKey, enrichReady]);

  useEffect(() => {
    if (!autoApplyFirst || touchedRef.current) return;
    if (!suggestions.length) return;
    const next = pickBestSuggestion(suggestions);
    if (!next) return;
    const current = value.trim();
    const lastApplied = lastAutoAppliedRef.current ?? '';
    if (current && current !== lastApplied) return;
    if (current === next) {
      lastAutoAppliedRef.current = next;
      return;
    }
    if (current && lastApplied && current === lastApplied && next.length > current.length) {
      lastAutoAppliedRef.current = next;
      onChange(next);
      return;
    }
    if (!current) {
      lastAutoAppliedRef.current = next;
      onChange(next);
    }
  }, [autoApplyFirst, suggestions, value, onChange]);

  const chipSuggestions = useMemo(
    () =>
      suggestions
        .filter(isChipSuggestion)
        .filter((s) => s.trim() !== value.trim())
        .slice(0, 4),
    [suggestions, value],
  );

  const alternateOptions = useMemo(
    () =>
      suggestions
        .filter((s) => s.trim() && s.trim() !== value.trim())
        .slice(0, 3),
    [suggestions, value],
  );

  const showChipPicker = !filled && chipSuggestions.length > 0 && !touchedRef.current;
  const showPrefillBadge =
    filled &&
    autoApplyFirst &&
    enrichReady &&
    (lastAutoAppliedRef.current != null || suggestions.some((s) => s.trim() === value.trim()));

  const onFieldChange = (next: string) => {
    touchedRef.current = true;
    lastAutoAppliedRef.current = null;
    onChange(next);
  };

  const pickSuggestion = (s: string) => {
    touchedRef.current = true;
    lastAutoAppliedRef.current = null;
    onChange(s);
    setAlternatesOpen(false);
  };

  return (
    <div className={cn('space-y-2.5', className)}>
      {showPrefillBadge ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={onbPrefillBadge}>
            <Sparkles className="size-2.5 text-[color:var(--onb-blue)]" aria-hidden />
            From your sources
          </span>
          {alternateOptions.length > 0 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setAlternatesOpen((o) => !o)}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[color:var(--onb-blue)] hover:underline"
            >
              Other options
              <ChevronDown
                className={cn('size-3 transition-transform', alternatesOpen && 'rotate-180')}
                aria-hidden
              />
            </button>
          ) : null}
        </div>
      ) : null}

      {showChipPicker ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Quick suggestions">
          {chipSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => pickSuggestion(s)}
              className={cn(onbChoiceChip, onbChoiceChipInactive)}
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}

      {alternatesOpen && alternateOptions.length > 0 ? (
        <ul className="space-y-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/50 p-2">
          {alternateOptions.map((s) => (
            <li key={s.slice(0, 48)}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => pickSuggestion(s)}
                className="w-full rounded-lg px-2.5 py-2 text-left text-[12px] leading-snug text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              >
                <span className="line-clamp-3">{s}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="relative">
        {useExpandable ? (
          <OnboardingExpandableTextField
            value={value}
            onChange={onFieldChange}
            placeholder={placeholder ?? 'Tap to add or edit your answer'}
            disabled={disabled}
            modalTitle={expandTitle}
            modalDescription={expandDescription}
            previewLines={Math.min(4, Math.max(2, Math.round(rows / 2)))}
            attachControl={attachControl}
            prefilled={showPrefillBadge}
            onFocus={() => {
              touchedRef.current = true;
            }}
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => onFieldChange(e.target.value)}
            disabled={disabled}
            placeholder={placeholder ?? 'Type your answer'}
            className={cn(onbQuizInputCls(), attachControl ? 'pr-12' : '')}
          />
        )}
        {useExpandable ? null : attachControl ? (
          <div className="absolute right-2 top-2">{attachControl}</div>
        ) : null}
      </div>
    </div>
  );
}
