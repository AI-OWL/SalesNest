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
        'flex h-full flex-col rounded-[1.35rem] px-5 py-5 sm:px-6 sm:py-6',
        isGood
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]'
          : 'bg-[color:var(--s2)] ring-1 ring-inset ring-[color:var(--line2)]',
      )}
    >
      <p
        className={cn(
          'text-[11px] font-semibold uppercase tracking-[0.12em]',
          isGood ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
        )}
      >
        {label.replace(/:\s*$/, '')}
      </p>
      <div
        className={cn(
          'mt-3 flex-1 text-[1.02rem] leading-[1.7] sm:text-[1.06rem] sm:leading-[1.72]',
          isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
        )}
      >
        {renderStyledBlock(text, {
          className: cn(
            'text-[1.02rem] leading-[1.7] sm:text-[1.06rem] sm:leading-[1.72]',
            isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
          ),
          style: { fontFamily: fontApp },
        })}
      </div>
      {why ? (
        <p className="mt-4 border-t border-[color:color-mix(in_oklab,var(--line2)_70%,transparent)] pt-3 text-[13.5px] leading-relaxed text-[color:var(--t2)]">
          {renderInlineMarkup(why)}
        </p>
      ) : null}
    </article>
  );
}
