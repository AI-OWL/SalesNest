import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { renderInlineMarkup } from './renderInlineMarkup';

const fontApp = 'var(--font-app)';

const BLUE_PILL =
  'bg-[color:var(--bt)] text-[color:var(--blue)] border-[color:var(--bb)]';

export function SectionTypePill({
  label,
  className,
}: {
  label: string;
  className?: string;
}): ReactNode {
  const text = label.trim();
  if (!text) return null;
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-full border px-2.5 py-1',
        'text-[11px] font-semibold uppercase tracking-[0.14em]',
        BLUE_PILL,
        className,
      )}
      style={{ fontFamily: fontApp }}
    >
      {renderInlineMarkup(text)}
    </span>
  );
}

export function looksLikeListText(text: string): boolean {
  return /^\s*[•*-]\s+/m.test(text.trim());
}

export function withFilledSectionLabels<T extends { label?: string; text: string }>(
  points: T[],
  pageHeading?: string,
): T[] {
  let lastLabel = (pageHeading || '').trim();
  return points.map((m) => {
    const own = m.label?.trim();
    if (own) {
      lastLabel = own;
      return { ...m, label: own };
    }
    const fallback = looksLikeListText(m.text)
      ? lastLabel || pageHeading || 'Key points'
      : lastLabel || pageHeading || undefined;
    if (fallback) lastLabel = fallback;
    return fallback ? { ...m, label: fallback } : m;
  });
}
