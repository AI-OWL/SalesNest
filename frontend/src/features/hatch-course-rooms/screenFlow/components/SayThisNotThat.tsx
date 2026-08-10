'use client';

/**
 * Simple Say this / Not this contrast — shared by tutor + static reads.
 */

import { cn } from '@/lib/utils';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';

const fontApp = 'var(--font-app)';

export function SayThisNotThat({
  good,
  bad,
  goodLabel = 'Say this',
  badLabel = 'Not this',
  className,
}: {
  good: string;
  bad?: string | null;
  goodLabel?: string;
  badLabel?: string;
  className?: string;
}) {
  const goodText = good.trim();
  const badText = (bad || '').trim();
  if (!goodText && !badText) return null;

  return (
    <div
      className={cn(
        'grid gap-4',
        badText ? 'sm:grid-cols-2' : 'grid-cols-1',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-example-pair
    >
      {goodText ? (
        <ExampleCard tone="good" label={goodLabel} text={goodText} />
      ) : null}
      {badText ? (
        <ExampleCard tone="bad" label={badLabel} text={badText} />
      ) : null}
    </div>
  );
}

function ExampleCard({
  tone,
  label,
  text,
  caption,
}: {
  tone: 'good' | 'bad';
  label: string;
  text: string;
  caption?: string;
}) {
  const isGood = tone === 'good';
  return (
    <article
      className={cn(
        'flex h-full flex-col rounded-2xl border px-4 py-4 sm:px-5 sm:py-5',
        isGood
          ? 'border-[color:color-mix(in_oklab,var(--blue)_32%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s1))]'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
      )}
    >
      <p
        className={cn(
          'text-[11px] font-semibold uppercase tracking-[0.14em]',
          isGood ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
        )}
      >
        {label.replace(/:\s*$/, '')}
      </p>
      <div className="mt-3 flex-1 text-[15px] leading-[1.65] text-[color:var(--t1)]">
        {renderStyledBlock(text, {
          className: 'text-[15px] leading-[1.65]',
          style: { fontFamily: fontApp },
        })}
      </div>
      {caption ? (
        <p className="mt-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
          {renderInlineMarkup(caption)}
        </p>
      ) : null}
    </article>
  );
}
