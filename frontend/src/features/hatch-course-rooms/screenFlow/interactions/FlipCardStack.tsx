'use client';

import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { cn } from '@/lib/utils';
import type { StandardReadMoment } from '../standardReadTypes';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface FlipCardStackProps extends InteractionBaseProps {
  moments: StandardReadMoment[];
}

export function FlipCardStack({
  moments,
  onComplete,
  onArtifact,
  variant = 'learner',
}: FlipCardStackProps) {
  const cards = useMemo(
    () => (moments.length ? moments : [{ kind: 'point' as const, text: 'No content.' }]),
    [moments],
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [seen, setSeen] = useState<Set<number>>(() => new Set());
  const doneRef = useRef(false);
  const touchStartX = useRef<number | null>(null);

  const card = cards[index];
  const allSeen = seen.size >= cards.length;

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  useEffect(() => {
    if (variant === 'admin' || doneRef.current || !allSeen) return;
    doneRef.current = true;
    const summary = cards
      .map((m) => (m.label ? `${m.label}: ${m.text}` : m.text))
      .join('\n');
    onArtifact?.({
      sourceFormat: 'flip_card_stack',
      content: summary.slice(0, 500),
      label: 'Key points',
    });
    onComplete();
  }, [allSeen, cards, onArtifact, onComplete, variant]);

  function markSeen(i: number) {
    setSeen((prev) => {
      if (prev.has(i)) return prev;
      const next = new Set(prev);
      next.add(i);
      return next;
    });
  }

  function flip() {
    setFlipped((f) => {
      const next = !f;
      if (next) markSeen(index);
      return next;
    });
  }

  function goTo(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= cards.length) return;
    setIndex(nextIndex);
    setFlipped(false);
  }

  function onTouchStart(e: TouchEvent) {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: TouchEvent) {
    const start = touchStartX.current;
    touchStartX.current = null;
    if (start == null) return;
    const end = e.changedTouches[0]?.clientX ?? start;
    const dx = end - start;
    if (Math.abs(dx) < 48) return;
    if (dx < 0) goTo(index + 1);
    else goTo(index - 1);
  }

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <p className="text-sm text-[color:var(--t2)]">
        Tap to reveal · swipe or use buttons for next ({index + 1}/{cards.length})
      </p>

      <div
        role="button"
        tabIndex={0}
        onClick={flip}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            flip();
          }
        }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className={cn(
          'min-h-[180px] cursor-pointer rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5',
          'select-none outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
        )}
      >
        {!flipped ? (
          <div className="flex h-full min-h-[140px] flex-col justify-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Card {index + 1}
            </p>
            <p className="mt-2 text-lg font-semibold text-[color:var(--t1)]">
              {card.label?.trim() || 'Tap to reveal'}
            </p>
            {!card.label?.trim() ? (
              <p className="mt-2 text-sm text-[color:var(--t2)]">Tap to flip</p>
            ) : (
              <p className="mt-2 text-sm text-[color:var(--t2)]">Tap to flip</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {card.label?.trim() ? (
              <p className="text-sm font-semibold text-[color:var(--blue)]">
                {renderInlineMarkup(card.label)}
              </p>
            ) : null}
            {renderStyledBlock(card.text, { style: { fontFamily: fontApp } })}
            {card.caption ? (
              <p className="text-[13px] text-[color:var(--t2)]">
                {renderInlineMarkup(card.caption)}
              </p>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="rounded-md border border-[color:var(--line2)] px-3 py-1.5 text-sm disabled:opacity-40"
          disabled={index <= 0}
          onClick={() => goTo(index - 1)}
        >
          Prev
        </button>
        <span className="text-xs text-[color:var(--t2)]">
          {seen.size}/{cards.length} revealed
        </span>
        <button
          type="button"
          className="rounded-md border border-[color:var(--line2)] px-3 py-1.5 text-sm disabled:opacity-40"
          disabled={index >= cards.length - 1}
          onClick={() => goTo(index + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
