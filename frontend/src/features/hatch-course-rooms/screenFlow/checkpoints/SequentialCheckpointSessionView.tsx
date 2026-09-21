'use client';

import { useCallback, useMemo, useState } from 'react';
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

/**
 * Orchestrates a SequentialCheckpointSession / PostReadCheck:
 * Q1 → (wrong: explain → alternate) → correct → Q2 → Q3 → onPassed.
 */
export function SequentialCheckpointSessionView({
  session,
  onPassed,
  fromPlaceholder = false,
  className,
}: {
  session: PostReadCheck;
  onPassed: () => void;
  fromPlaceholder?: boolean;
  className?: string;
}) {
  const items = useMemo(() => {
    const list = Array.isArray(session.items) ? session.items : [];
    return list.slice(0, POST_READ_CHECK_ITEM_COUNT);
  }, [session.items]);

  const [slot, setSlot] = useState<SlotState>(() =>
    initialSlot(items[0] as CheckpointQuestionItem, 0),
  );

  const item = items[slot.itemIndex] as CheckpointQuestionItem | undefined;
  const progressLabel = `${Math.min(slot.itemIndex + 1, items.length)} / ${items.length}`;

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
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          Quick check · {progressLabel}
        </p>
        {fromPlaceholder ? (
          <p className="text-[11px] text-[color:var(--a)]">Placeholder content</p>
        ) : null}
      </div>

      {item.taughtPoint ? (
        <p className="mb-3 text-xs text-[color:var(--t3)]">{item.taughtPoint}</p>
      ) : null}

      {slot.phase === 'explain' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">
              Not quite
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]">
              {slot.lastExplanation}
            </p>
          </div>
          <button
            type="button"
            onClick={continueAfterExplain}
            className="inline-flex h-11 w-full items-center justify-center rounded-2xl bg-[color:var(--blue)] px-4 text-sm font-semibold text-white"
          >
            Try a related question
          </button>
        </div>
      ) : (
        <CheckpointQuestionPlayer
          type={item.type}
          variant={slot.variant as never}
          attemptKey={slot.attemptKey}
          onCorrect={handleCorrect}
          onIncorrect={handleIncorrect}
          mode="embedded"
        />
      )}
    </div>
  );
}
