'use client';

/**
 * Say this / Not this contrast — soft 2-column cards (stacked on narrow viewports).
 * Shared by tutor + static reads.
 */

import { cn } from '@/lib/utils';
import { isMetaCaption, isStiffWhyCaption } from '../sanitizeReadCaptions';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';

const fontApp = 'var(--font-app)';

function learnerWhyCaption(raw?: string | null): string | null {
  const t = (raw || '').trim();
  if (!t || isMetaCaption(t) || isStiffWhyCaption(t)) return null;
  return t;
}

export function SayThisNotThat({
  good,
  bad,
  goodLabel = 'Say this',
  badLabel = 'Not this',
  goodCaption,
  badCaption,
  className,
}: {
  good: string;
  bad?: string | null;
  goodLabel?: string;
  badLabel?: string;
  goodCaption?: string | null;
  badCaption?: string | null;
  className?: string;
}) {
  const goodText = good.trim();
  const badText = (bad || '').trim();
  if (!goodText && !badText) return null;

  return (
    <div
      className={cn(
        'grid gap-4',
        badText && goodText ? 'sm:grid-cols-2' : 'grid-cols-1',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-example-pair
    >
      {goodText ? (
        <ExampleCard
          tone="good"
          label={goodLabel}
          text={goodText}
          caption={goodCaption}
        />
      ) : null}
      {badText ? (
        <ExampleCard
          tone="bad"
          label={badLabel}
          text={badText}
          caption={badCaption}
        />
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
  caption?: string | null;
}) {
  const isGood = tone === 'good';
  const why = learnerWhyCaption(caption);

  return (
    <article
      className={cn(
        'flex h-full flex-col rounded-2xl border px-5 py-4 sm:px-5 sm:py-5',
        isGood
          ? 'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))]'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
      )}
    >
      <p
        className={cn(
          'text-sm font-medium',
          isGood ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
        )}
      >
        {label.replace(/:\s*$/, '')}
      </p>
      <div
        className={cn(
          'mt-2.5 flex-1 text-[0.98rem] leading-[1.65] sm:text-[1.05rem]',
          isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
        )}
      >
        {renderStyledBlock(text, {
          className: cn(
            'text-[0.98rem] leading-[1.65] sm:text-[1.05rem]',
            isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
          ),
          style: { fontFamily: fontApp },
        })}
      </div>
      {why ? (
        <p className="mt-3 text-[0.9rem] leading-relaxed text-[color:var(--t2)]">
          {renderInlineMarkup(why)}
        </p>
      ) : null}
    </article>
  );
}
