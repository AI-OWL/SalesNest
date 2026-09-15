import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { renderInlineMarkup } from './renderInlineMarkup';

const fontApp = 'var(--font-app)';

/** Three tones from existing tokens — same mapping on every read module. */
export type SectionLabelTone = 'context' | 'why' | 'focus';

export function sectionLabelTone(label: string): SectionLabelTone {
  const t = label.trim().toLowerCase();
  if (/\bwhy\b|matters|explain|because/.test(t)) return 'why';
  if (
    /\bfocus\b|\bkey\b|offer|outcome|value|takeaway|tip|points|list/.test(t)
  ) {
    return 'focus';
  }
  return 'context';
}

const TONE_PILL: Record<SectionLabelTone, string> = {
  context:
    'bg-[color:var(--bt)] text-[color:var(--blue)] border-[color:var(--bb)]',
  why: 'bg-[color:var(--at)] text-[color:var(--a)] border-[color:var(--ab)]',
  focus: 'bg-[color:var(--gt)] text-[color:var(--g)] border-[color:var(--gb)]',
};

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
        TONE_PILL[sectionLabelTone(text)],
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
