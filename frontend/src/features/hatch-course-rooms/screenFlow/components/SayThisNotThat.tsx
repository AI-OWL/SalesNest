'use client';

/**
 * Say this / Not this contrast — calm equal-height cards for in-course reads.
 * Shared by tutor + static reads.
 */

import { Check, Minus } from 'lucide-react';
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
        'grid items-stretch gap-3 sm:gap-4',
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
  const cleanLabel = label.replace(/:\s*$/, '').trim() || (isGood ? 'Say this' : 'Not this');

  return (
    <article
      className={cn(
        'flex h-full min-h-0 flex-col rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 sm:px-5 sm:py-4',
        isGood
          ? 'shadow-[0_1px_0_color-mix(in_oklab,var(--g)_18%,transparent)]'
          : 'shadow-[0_1px_0_color-mix(in_oklab,var(--t3)_10%,transparent)]',
      )}
    >
      <header className="flex items-center gap-2">
        <span
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-full',
            isGood
              ? 'bg-[color:color-mix(in_oklab,var(--g)_16%,var(--s2))] text-[color:var(--g)]'
              : 'bg-[color:var(--s2)] text-[color:var(--t3)]',
          )}
          aria-hidden
        >
          {isGood ? <Check className="size-3 stroke-[2.5]" /> : <Minus className="size-3 stroke-[2.5]" />}
        </span>
        <p
          className={cn(
            'text-sn-xs font-semibold tracking-[0.04em]',
            isGood ? 'text-[color:var(--g)]' : 'text-[color:var(--t3)]',
          )}
        >
          {cleanLabel}
        </p>
      </header>

      <div
        className={cn(
          'mt-3 flex-1 text-[0.98rem] leading-[1.65] sm:text-[1.02rem] sm:leading-[1.68]',
          isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
        )}
      >
        <span className="sr-only">{isGood ? 'Preferred line: ' : 'Avoid saying: '}</span>
        {renderStyledBlock(text, {
          className: cn(
            'text-[0.98rem] leading-[1.65] sm:text-[1.02rem] sm:leading-[1.68]',
            isGood ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
          ),
          style: { fontFamily: fontApp },
        })}
      </div>

      {why ? (
        <p className="mt-3 text-sn-xs leading-relaxed text-[color:var(--t3)]">
          <span className="font-medium text-[color:var(--t2)]">Why · </span>
          {renderInlineMarkup(why)}
        </p>
      ) : null}
    </article>
  );
}
