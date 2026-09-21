'use client';

import { useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { KnowledgeCheckScreen } from '../screenFlowTypes';
import { SequentialCheckpointSessionView } from './SequentialCheckpointSessionView';
import {
  catalogExampleVariant,
  isValidPostReadCheck,
} from './postReadCheck';
import {
  isCheckpointQuestionItem,
  type CheckpointQuestionItem,
  type SequentialCheckpointSession,
} from './checkpointQuestionContract';
import { isCheckpointBlockType, type CheckpointBlockType } from './checkpointTypes';

const fontApp = 'var(--font-app)';

const MIN_ITEMS = 5;
const MAX_ITEMS = 7;

function buildPlaceholderKnowledgeCheck(): SequentialCheckpointSession {
  const types: CheckpointBlockType[] = [
    'checkpoint_mcq',
    'checkpoint_rank_priority',
    'checkpoint_circle_category',
    'checkpoint_true_false',
    'checkpoint_build_response',
  ];
  const items = types.map((type, i) => {
    const primary = catalogExampleVariant(type);
    return {
      id: `kc-placeholder-${i + 1}`,
      type,
      taughtPoint: 'Placeholder — replace with module-specific checks',
      primary,
      alternates: [
        {
          ...primary,
          explanation: `${String((primary as { explanation?: string }).explanation || '')} (related take)`.trim(),
        },
      ],
    } as CheckpointQuestionItem;
  });
  return { version: 1, items };
}

function resolveKnowledgeCheckSession(
  payload: KnowledgeCheckScreen['payload'] | null | undefined,
): { session: SequentialCheckpointSession; fromPlaceholder: boolean } {
  if (!payload || typeof payload !== 'object') {
    return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
  }
  if (payload.version !== 1 || !Array.isArray(payload.items)) {
    // Tolerate Feature 1-shaped packs of length 3 only as last resort.
    if (isValidPostReadCheck(payload)) {
      return { session: payload, fromPlaceholder: false };
    }
    return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
  }
  const items = payload.items.filter(
    (it): it is CheckpointQuestionItem =>
      isCheckpointQuestionItem(it) &&
      isCheckpointBlockType((it as CheckpointQuestionItem).type),
  );
  if (items.length >= MIN_ITEMS && items.length <= MAX_ITEMS) {
    return { session: { version: 1, items }, fromPlaceholder: false };
  }
  if (items.length >= 3) {
    // Partial pack — still playable; pad is better than full catalog swap.
    return {
      session: { version: 1, items: items.slice(0, MAX_ITEMS) },
      fromPlaceholder: false,
    };
  }
  return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
}

/**
 * Full-screen Feature 2 host: module pre-assessment before voice certification.
 * Reuses SequentialCheckpointSessionView (same engine as post-read checks).
 */
export function KnowledgeCheckScreenView({
  screen,
  onComplete,
}: {
  screen: KnowledgeCheckScreen;
  onComplete: () => void;
}) {
  const { session, fromPlaceholder } = useMemo(
    () => resolveKnowledgeCheckSession(screen.payload),
    [screen.payload],
  );
  const title =
    (typeof screen.payload?.title === 'string' && screen.payload.title.trim()) ||
    'Knowledge check';

  const handlePassed = useCallback(() => {
    onComplete();
  }, [onComplete]);

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ fontFamily: fontApp }}>
      <div className="shrink-0 border-b border-slate-200/80 px-4 py-3 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Pre-assessment
        </p>
        <h1 className="mt-0.5 text-lg font-semibold text-slate-900 sm:text-xl">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Answer each check to unlock the live voice assessment.
        </p>
        {fromPlaceholder ? (
          <p className="mt-1 text-xs text-amber-700">
            Placeholder questions — lesson-specific checks are still generating.
          </p>
        ) : null}
      </div>
      <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6')}>
        <SequentialCheckpointSessionView
          session={session}
          onPassed={handlePassed}
          fromPlaceholder={fromPlaceholder}
          maxItems={MAX_ITEMS}
        />
      </div>
    </div>
  );
}
