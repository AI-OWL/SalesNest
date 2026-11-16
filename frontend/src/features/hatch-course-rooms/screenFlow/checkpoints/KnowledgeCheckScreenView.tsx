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
    return {
      session: { version: 1, items: items.slice(0, MAX_ITEMS) },
      fromPlaceholder: false,
    };
  }
  return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
}

function friendlyTitle(raw: string | undefined): string {
  const t = (raw || '').trim();
  if (!t) return 'Before the live call';
  const low = t.toLowerCase();
  if (
    low === 'knowledge check' ||
    low === 'pre-assessment' ||
    low === 'preassessment' ||
    low === 'pre assessment'
  ) {
    return 'Before the live call';
  }
  return t;
}

/**
 * Full-screen Feature 2 host: checkpoint session before voice certification.
 * Matches checkpoint / lesson block chrome.
 */
export function KnowledgeCheckScreenView({
  screen,
  onComplete,
  rematchNonce = 0,
}: {
  screen: KnowledgeCheckScreen;
  onComplete: () => void;
  rematchNonce?: number;
}) {
  const { session, fromPlaceholder } = useMemo(
    () => resolveKnowledgeCheckSession(screen.payload),
    [screen.payload],
  );

  const handlePassed = useCallback(() => {
    onComplete();
  }, [onComplete]);

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[var(--lesson-content-max,640px)]',
        'px-6 pt-4 pb-6 sm:px-10 sm:pt-6 lg:px-12',
      )}
      style={{ fontFamily: fontApp }}
    >
      <header className="mb-7">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          Checkpoint
        </p>
        <h2 className="mt-2 text-[1.65rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]">
          {friendlyTitle(screen.payload?.title)}
        </h2>
        <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">
          Five questions on what you just learned — answer each one correctly before you continue to the voice check.
          {rematchNonce > 0
            ? ' Rematch mode: these are alternate questions from the same lesson points.'
            : ''}
        </p>
        {fromPlaceholder ? (
          <p className="mt-2 text-sm text-[color:var(--a)]">
            Practice questions — lesson-specific checks are still generating.
          </p>
        ) : null}
      </header>

      <SequentialCheckpointSessionView
        key={`kc-session-${rematchNonce}`}
        session={session}
        onPassed={handlePassed}
        fromPlaceholder={fromPlaceholder}
        maxItems={MIN_ITEMS}
        density="page"
        timed
        attemptSeed={rematchNonce}
      />
    </div>
  );
}
