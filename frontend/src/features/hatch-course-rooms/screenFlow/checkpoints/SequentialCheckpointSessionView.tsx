'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { CheckpointQuestionPlayer } from './CheckpointQuestionPlayer';
import {
  pickStartingVariant,
  type CheckpointQuestionItem,
  type CheckpointQuestionResult,
  type CheckpointQuestionVariant,
  type PostReadCheck,
} from './checkpointQuestionContract';
import { POST_READ_CHECK_ITEM_COUNT } from './postReadCheck';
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

function initialSlot(
  item: CheckpointQuestionItem,
  itemIndex: number,
  attemptSeed = 0,
): SlotState {
  // Offset by item index so rematch questions aren't all the same alternate slot.
  const start = pickStartingVariant(item, attemptSeed + itemIndex);
  return {
    itemIndex,
    attemptKey: start.key,
    variant: start.variant,
    usedKeys: new Set([start.key]),
    phase: 'question',
    lastExplanation: '',
  };
}

/**
 * Orchestrates a SequentialCheckpointSession / PostReadCheck:
 * Q1 → (wrong: explain → next) → Q2 → Q3 → onPassed.
 */
export function SequentialCheckpointSessionView({
  session,
  onPassed,
  showAdminFallbackWarning = false,
  className,
  maxItems,
  density = 'page',
  timed = false,
  questionSeconds = KNOWLEDGE_CHECK_QUESTION_SECONDS,
  attemptSeed = 0,
}: {
  session: PostReadCheck;
  onPassed: () => void;
  /** Admin preview only — marks catalog fallback items in the session chrome. */
  showAdminFallbackWarning?: boolean;
  className?: string;
  /** Cap items (Feature 1 post-read = 3; Feature 2 knowledge check = 5–7). */
  maxItems?: number;
  /** `modal` = denser chrome for PostReadCheckPopup. */
  density?: 'modal' | 'page';
  /** Per-question countdown (pre-assessment). */
  timed?: boolean;
  questionSeconds?: number;
  /** Rematch nonce — rotates which alternate opens first so questions change. */
  attemptSeed?: number;
}) {
  const items = useMemo(() => {
    const list = Array.isArray(session.items) ? session.items : [];
    const cap = maxItems ?? POST_READ_CHECK_ITEM_COUNT;
    return list.slice(0, Math.max(1, cap));
  }, [session.items, maxItems]);

  const [slot, setSlot] = useState<SlotState>(() =>
    initialSlot(items[0] as CheckpointQuestionItem, 0, attemptSeed),
  );

  // Full remount when rematch seed changes (parent should also key the tree).
  useEffect(() => {
    if (!items[0]) return;
    setSlot(initialSlot(items[0] as CheckpointQuestionItem, 0, attemptSeed));
  }, [attemptSeed, items]);

  const item = items[slot.itemIndex] as CheckpointQuestionItem | undefined;

  const advanceAfterCorrect = useCallback(() => {
    const nextIndex = slot.itemIndex + 1;
    if (nextIndex >= items.length) {
      onPassed();
      return;
    }
    const nextItem = items[nextIndex] as CheckpointQuestionItem;
    setSlot(initialSlot(nextItem, nextIndex, attemptSeed));
  }, [attemptSeed, items, onPassed, slot.itemIndex]);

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
    advanceAfterCorrect();
  }, [advanceAfterCorrect]);

  useEffect(() => {
    if (slot.phase !== 'explain') return;
    const t = window.setTimeout(() => continueAfterExplain(), 2200);
    return () => window.clearTimeout(t);
  }, [continueAfterExplain, slot.phase, slot.attemptKey]);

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
        <p className="text-sn-sm font-semibold tabular-nums text-[color:var(--t2)]">
          {slot.itemIndex + 1} of {items.length}
        </p>
        {showAdminFallbackWarning ? (
          <p className="text-sn-xs font-medium text-[color:var(--a)]">Fallback content</p>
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
              <p className="text-sn-sm font-semibold text-[color:var(--r)]">Not quite</p>
              <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]">
                {slot.lastExplanation}
              </p>
            </div>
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
