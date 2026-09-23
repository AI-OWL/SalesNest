'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { CheckpointQuestionPlayer } from './CheckpointQuestionPlayer';
import {
  pickNextAlternate,
  primaryKey,
  type CheckpointQuestionItem,
  type CheckpointQuestionResult,
  type CheckpointQuestionVariant,
  type PostReadCheck,
} from './checkpointQuestionContract';
import { POST_READ_CHECK_ITEM_COUNT } from './postReadCheck';
import { cpPrimaryBtn } from './checkpointUi';
import { useSetLessonTopBarTimer } from './lessonTopBarTimer';

const fontApp = 'var(--font-app)';
/** Seconds allowed per pre-assessment question. */
export const KNOWLEDGE_CHECK_QUESTION_SECONDS = 45;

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
  timed = false,
  questionSeconds = KNOWLEDGE_CHECK_QUESTION_SECONDS,
}: {
  session: PostReadCheck;
  onPassed: () => void;
  fromPlaceholder?: boolean;
  className?: string;
  /** Cap items (Feature 1 post-read = 3; Feature 2 knowledge check = 5–7). */
  maxItems?: number;
  /** `modal` = denser chrome for PostReadCheckPopup. */
  density?: 'modal' | 'page';
  /** Per-question countdown (pre-assessment). */
  timed?: boolean;
  questionSeconds?: number;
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
    (result?: CheckpointQuestionResult) => {
      if (!item) return;
      const explanation =
        (result?.explanation && result.explanation.trim()) ||
        (typeof (slot.variant as { explanation?: string }).explanation === 'string'
          ? String((slot.variant as { explanation?: string }).explanation)
          : 'Not quite — review the idea, then try again with a different question.');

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
    const next = pickNextAlternate(item, slot.usedKeys, slot.variant);
    if (next) {
      const used = new Set(slot.usedKeys);
      used.add(next.key);
      setSlot({
        itemIndex: slot.itemIndex,
        attemptKey: next.key,
        variant: next.variant,
        usedKeys: used,
        phase: 'question',
        lastExplanation: '',
      });
      return;
    }
    // No unused alternate — retry this prompt. Never skip ahead after a wrong answer.
    setSlot((prev) => ({
      ...prev,
      attemptKey: `${prev.attemptKey}::retry:${Date.now()}`,
      phase: 'question',
      lastExplanation: '',
    }));
  }, [item, slot.itemIndex, slot.usedKeys, slot.variant]);

  const setTopTimer = useSetLessonTopBarTimer();
  const timerActive = timed && slot.phase === 'question';

  useEffect(() => {
    if (!timerActive) {
      setTopTimer(null);
      return;
    }
    setTopTimer({ runId: slot.attemptKey, seconds: questionSeconds });
    const id = window.setTimeout(() => {
      handleIncorrect({
        correct: false,
        explanation:
          "Time’s up. Here’s the idea — then try a different question on the same concept.",
      });
    }, questionSeconds * 1000);
    return () => {
      window.clearTimeout(id);
      setTopTimer(null);
    };
  }, [handleIncorrect, questionSeconds, setTopTimer, slot.attemptKey, timerActive]);

  if (!item || items.length === 0) {
    return (
      <p className="text-sm text-[color:var(--t2)]" style={{ fontFamily: fontApp }}>
        This check is missing its questions.
      </p>
    );
  }

  const modal = density === 'modal';

  return (
    <div className={cn('w-full', className)} style={{ fontFamily: fontApp }}>
      <div
        className={cn(
          'mb-5 flex items-center justify-between gap-3',
          modal && 'mb-6',
        )}
      >
        <p className="text-[13px] font-semibold tabular-nums text-[color:var(--t2)]">
          {slot.itemIndex + 1} of {items.length}
        </p>
        {fromPlaceholder ? (
          <p className="text-[12px] font-medium text-[color:var(--a)]">Practice questions</p>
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
            transition={{ duration: 0.16 }}
          >
            <div
              className={cn(
                'rounded-2xl px-4 py-4 sm:px-5',
                'border border-[color:color-mix(in_oklab,var(--r)_32%,var(--line2))]',
                'bg-[color:var(--rt)]',
              )}
            >
              <p className="text-[13px] font-semibold text-[color:var(--r)]">Not quite</p>
              <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]">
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
              Try again
            </button>
          </motion.div>
        ) : (
          <motion.div
            key={`q-${slot.itemIndex}-${slot.attemptKey}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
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
