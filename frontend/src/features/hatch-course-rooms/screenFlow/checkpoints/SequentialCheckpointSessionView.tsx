'use client';

import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CheckpointQuestionPlayer } from './CheckpointQuestionPlayer';
import {
  alternateKey,
  pickNextAlternate,
  primaryKey,
  type CheckpointQuestionItem,
  type CheckpointQuestionResult,
  type CheckpointQuestionVariant,
  type PostReadCheck,
} from './checkpointQuestionContract';
import { POST_READ_CHECK_ITEM_COUNT } from './postReadCheck';
import { cpPrimaryBtn } from './checkpointUi';

const fontApp = 'var(--font-app)';

type SlotState = {
  itemIndex: number;
  attemptKey: string;
  variant: CheckpointQuestionVariant;
  usedKeys: Set<string>;
  phase: 'question' | 'explain';
  lastExplanation: string;
};

function initialSlot(item: CheckpointQuestionItem, itemIndex: number): SlotState {
  return {
    itemIndex,
    attemptKey: primaryKey(item.id),
    variant: item.primary as CheckpointQuestionVariant,
    usedKeys: new Set([primaryKey(item.id)]),
    phase: 'question',
    lastExplanation: '',
  };
}

function ProgressDots({
  total,
  current,
}: {
  total: number;
  current: number;
}) {
  return (
    <div className="flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: total }, (_, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <span
            key={i}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300',
              active ? 'w-5 bg-[color:var(--blue)]' : 'w-1.5',
              done && !active
                ? 'bg-[color:var(--g)]'
                : !active
                  ? 'bg-[color:color-mix(in_oklab,var(--t2)_35%,transparent)]'
                  : undefined,
            )}
          />
        );
      })}
    </div>
  );
}

/**
 * Orchestrates a SequentialCheckpointSession / PostReadCheck:
 * Q1 → (wrong: explain → alternate) → correct → Q2 → Q3 → onPassed.
 */
export function SequentialCheckpointSessionView({
  session,
  onPassed,
  fromPlaceholder = false,
  className,
  maxItems,
  density = 'page',
}: {
  session: PostReadCheck;
  onPassed: () => void;
  fromPlaceholder?: boolean;
  className?: string;
  /** Cap items (Feature 1 post-read = 3; Feature 2 knowledge check = 5–7). */
  maxItems?: number;
  /** `modal` = denser chrome for PostReadCheckPopup. */
  density?: 'modal' | 'page';
}) {
  const items = useMemo(() => {
    const list = Array.isArray(session.items) ? session.items : [];
    const cap = maxItems ?? POST_READ_CHECK_ITEM_COUNT;
    return list.slice(0, Math.max(1, cap));
  }, [session.items, maxItems]);

  const [slot, setSlot] = useState<SlotState>(() =>
    initialSlot(items[0] as CheckpointQuestionItem, 0),
  );

  const item = items[slot.itemIndex] as CheckpointQuestionItem | undefined;
  const progressLabel = `${Math.min(slot.itemIndex + 1, items.length)} of ${items.length}`;

  const advanceAfterCorrect = useCallback(() => {
    const nextIndex = slot.itemIndex + 1;
    if (nextIndex >= items.length) {
      onPassed();
      return;
    }
    const nextItem = items[nextIndex] as CheckpointQuestionItem;
    setSlot(initialSlot(nextItem, nextIndex));
  }, [items, onPassed, slot.itemIndex]);

  const handleCorrect = useCallback(() => {
    advanceAfterCorrect();
  }, [advanceAfterCorrect]);

  const handleIncorrect = useCallback(
    (result: CheckpointQuestionResult) => {
      if (!item) return;
      const explanation =
        (result.explanation && result.explanation.trim()) ||
        (typeof (slot.variant as { explanation?: string }).explanation === 'string'
          ? String((slot.variant as { explanation?: string }).explanation)
          : 'Not quite — review the idea, then try a related question.');

      setSlot((prev) => ({
        ...prev,
        phase: 'explain',
        lastExplanation: explanation,
      }));
    },
    [item, slot.variant],
  );

  const continueAfterExplain = useCallback(() => {
    if (!item) return;
    const next = pickNextAlternate(item, slot.usedKeys);
    if (next) {
      let altIndex = -1;
      for (let i = 0; i < item.alternates.length; i += 1) {
        if (item.alternates[i] === next) {
          altIndex = i;
          break;
        }
      }
      if (altIndex < 0) {
        altIndex = item.alternates.findIndex(
          (alt) => JSON.stringify(alt) === JSON.stringify(next),
        );
      }
      const key =
        altIndex >= 0 ? alternateKey(item.id, altIndex) : `${item.id}::alt:fallback`;
      const used = new Set(slot.usedKeys);
      used.add(key);
      setSlot({
        itemIndex: slot.itemIndex,
        attemptKey: key,
        variant: next as CheckpointQuestionVariant,
        usedKeys: used,
        phase: 'question',
        lastExplanation: '',
      });
      return;
    }
    // Pool exhausted — re-ask primary with a fresh attempt key.
    const retryKey = `${primaryKey(item.id)}::retry:${slot.usedKeys.size}`;
    const used = new Set(slot.usedKeys);
    used.add(retryKey);
    setSlot({
      itemIndex: slot.itemIndex,
      attemptKey: retryKey,
      variant: item.primary as CheckpointQuestionVariant,
      usedKeys: used,
      phase: 'question',
      lastExplanation: '',
    });
  }, [item, slot.itemIndex, slot.usedKeys]);

  if (!item || items.length === 0) {
    return (
      <p className="text-sm text-[color:var(--t2)]" style={{ fontFamily: fontApp }}>
        This check is missing its questions.
      </p>
    );
  }

  return (
    <div className={cn('w-full', className)} style={{ fontFamily: fontApp }}>
      <div
        className={cn(
          'mb-4 flex items-center justify-between gap-3',
          density === 'modal' && 'mb-5',
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <ProgressDots total={items.length} current={slot.itemIndex} />
          <p className="text-[12px] font-semibold tabular-nums text-[color:var(--t2)]">
            {progressLabel}
          </p>
        </div>
        {fromPlaceholder ? (
          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              'bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]',
              'ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--a)_28%,transparent)]',
            )}
          >
            Placeholder
          </span>
        ) : null}
      </div>

      <AnimatePresence mode="wait">
        {slot.phase === 'explain' ? (
          <motion.div
            key={`explain-${slot.itemIndex}-${slot.attemptKey}`}
            className="space-y-4"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div
              className={cn(
                'rounded-2xl px-4 py-4 sm:px-5',
                'border border-[color:color-mix(in_oklab,var(--a)_32%,var(--line2))]',
                'bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))]',
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-lg',
                    'bg-[color:color-mix(in_oklab,var(--a)_18%,var(--s1))]',
                  )}
                >
                  <Lightbulb
                    className="size-3.5 text-[color:var(--a)]"
                    strokeWidth={2.25}
                    aria-hidden
                  />
                </span>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--a)]">
                  Not quite — here&apos;s why
                </p>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[color:var(--t1)]">
                {slot.lastExplanation}
              </p>
            </div>
            <button
              type="button"
              onClick={continueAfterExplain}
              className={cn(
                cpPrimaryBtn,
                'inline-flex h-11 w-full items-center justify-center',
              )}
            >
              Try a related question
            </button>
          </motion.div>
        ) : (
          <motion.div
            key={`q-${slot.itemIndex}-${slot.attemptKey}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {item.taughtPoint ? (
              <p
                className={cn(
                  'mb-3 text-[12px] leading-relaxed text-[color:var(--t3)]',
                  'line-clamp-2',
                )}
              >
                {item.taughtPoint}
              </p>
            ) : null}
            <CheckpointQuestionPlayer
              type={item.type}
              variant={slot.variant as never}
              attemptKey={slot.attemptKey}
              onCorrect={handleCorrect}
              onIncorrect={handleIncorrect}
              mode="embedded"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
