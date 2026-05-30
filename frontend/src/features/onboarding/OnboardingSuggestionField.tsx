'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import {
  fetchOnboardingStepSuggestions,
  type OnboardingSuggestionContext,
} from '@/features/onboarding/fetchOnboardingStepSuggestions';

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
  /** Extra control (e.g. document attach button) inside the field area */
  attachControl?: React.ReactNode;
  disabled?: boolean;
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
}: Props) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const cacheKeyRef = useRef('');

  useEffect(() => {
    const ctxKey = JSON.stringify({ stepKey, questionKey, context });
    if (cacheKeyRef.current === ctxKey) return;
    cacheKeyRef.current = ctxKey;

    let cancelled = false;
    setLoading(true);
    void fetchOnboardingStepSuggestions(stepKey, questionKey, context).then((res) => {
      if (cancelled) return;
      setSuggestions(res.suggestions);
      setHint(res.hint);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [stepKey, questionKey, context]);

  const inputCls = cn(
    onbQuizInputCls(),
    multiline ? `min-h-[${Math.max(100, rows * 24)}px] resize-none` : '',
    attachControl ? 'pr-12' : '',
    className,
  );

  return (
    <div className="space-y-3">
      {(loading || suggestions.length > 0) && (
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2.5">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            {loading ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-3.5 text-[color:var(--blue)]" aria-hidden />
            )}
            Suggested answers
          </div>
          {loading && !suggestions.length ? (
            <p className="text-[12px] text-[color:var(--t3)]">Generating suggestions from your company profile…</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s.slice(0, 48)}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(s)}
                  className={cn(
                    'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-left text-[12px] leading-snug text-[color:var(--t1)] transition-colors',
                    'hover:border-[color:var(--blue)] hover:bg-[color:var(--bt)]',
                    value.trim() === s.trim() && 'border-[color:var(--blue)] bg-[color:var(--bt)]',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {hint ? <p className="mt-2 text-[11px] text-[color:var(--t3)]">{hint}</p> : null}
        </div>
      )}

      <div className="relative">
        {multiline ? (
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={rows}
            disabled={disabled}
            placeholder={placeholder ?? 'Type your answer or pick a suggestion above'}
            className={inputCls}
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            placeholder={placeholder ?? 'Type your answer or pick a suggestion above'}
            className={inputCls}
          />
        )}
        {attachControl ? <div className="absolute right-2 top-2">{attachControl}</div> : null}
      </div>
      <p className="text-[11px] text-[color:var(--t3)]">
        Pick a suggestion, attach a document on this step, or write your own answer.
      </p>
    </div>
  );
}
