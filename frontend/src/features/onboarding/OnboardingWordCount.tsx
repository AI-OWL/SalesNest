'use client';

import { MAX_ONBOARDING_TEXT_WORDS, countWords, wordsOverLimit } from '@/features/onboarding/onbWordLimit';

export function OnboardingWordCount({ text }: { text: string }) {
  const w = countWords(text);
  const over = wordsOverLimit(text);
  if (over > 0) {
    return (
      <p className="mt-1 text-[11px] text-amber-500/95" role="status">
        {over} word{over === 1 ? '' : 's'} over {MAX_ONBOARDING_TEXT_WORDS} — shorten your answer or attach a PDF/DOCX.
      </p>
    );
  }
  return (
    <p className="mt-1 text-[11px] text-[color:var(--t3)]">
      {w} / {MAX_ONBOARDING_TEXT_WORDS} words
    </p>
  );
}
