'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { KnowledgeCheckScreen } from '../screenFlowTypes';
import { SequentialCheckpointSessionView } from './SequentialCheckpointSessionView';
import { CheckpointUnpreparedView } from './CheckpointUnpreparedView';
import {
  catalogExampleVariant,
  isValidPostReadCheck,
} from './postReadCheck';
import {
  checkpointSessionUsesFallback,
  payloadMarksContentFallback,
} from './checkpointPlaceholder';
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
  const payloadRow = (payload && typeof payload === 'object'
    ? (payload as Record<string, unknown>)
  : null);

  if (payloadMarksContentFallback(payloadRow)) {
    return { session: { version: 1, items: [] }, fromPlaceholder: true };
  }

  if (!payload || typeof payload !== 'object') {
    return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
  }
  if (payload.version !== 1 || !Array.isArray(payload.items)) {
    if (isValidPostReadCheck(payload)) {
      const usesFallback = checkpointSessionUsesFallback(payload);
      return { session: payload, fromPlaceholder: usesFallback };
    }
    return { session: buildPlaceholderKnowledgeCheck(), fromPlaceholder: true };
  }
  const items = payload.items.filter(
    (it): it is CheckpointQuestionItem =>
      isCheckpointQuestionItem(it) &&
      isCheckpointBlockType((it as CheckpointQuestionItem).type),
  );
  const session: SequentialCheckpointSession = { version: 1, items: items.slice(0, MAX_ITEMS) };
  if (checkpointSessionUsesFallback(session)) {
    return { session, fromPlaceholder: true };
  }
  if (items.length >= MIN_ITEMS && items.length <= MAX_ITEMS) {
    return { session, fromPlaceholder: false };
  }
  if (items.length >= 3) {
    return { session: { version: 1, items: items.slice(0, MAX_ITEMS) }, fromPlaceholder: false };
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
  variant = 'learner',
  preview = false,
  moduleId,
}: {
  screen: KnowledgeCheckScreen;
  onComplete: () => void;
  rematchNonce?: number;
  variant?: 'learner' | 'admin';
  preview?: boolean;
  moduleId?: string;
}) {
  const showAdminFallbackUi = variant === 'admin' || preview;
  const { session, fromPlaceholder } = useMemo(
    () => resolveKnowledgeCheckSession(screen.payload),
    [screen.payload],
  );

  useEffect(() => {
    if (!fromPlaceholder || variant !== 'learner') return;
    console.warn('[hatch-check] knowledge_check_unprepared', {
      moduleId: moduleId ?? null,
      blockId: screen.id,
    });
  }, [fromPlaceholder, moduleId, screen.id, variant]);

  const handlePassed = useCallback(() => {
    onComplete();
  }, [onComplete]);

  const title = friendlyTitle(screen.payload?.title);

  const displaySession = useMemo(() => {
    if (session.items.length > 0) return session;
    if (fromPlaceholder && showAdminFallbackUi) return buildPlaceholderKnowledgeCheck();
    return session;
  }, [fromPlaceholder, session, showAdminFallbackUi]);

  if (fromPlaceholder && !showAdminFallbackUi) {
    return (
      <CheckpointUnpreparedView
        title={title}
        onContinue={handlePassed}
      />
    );
  }

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[var(--lesson-content-max,640px)]',
        'px-6 pt-4 pb-6 sm:px-10 sm:pt-6 lg:px-12',
      )}
      style={{ fontFamily: fontApp }}
    >
      {fromPlaceholder && showAdminFallbackUi ? (
        <p
          className="mb-5 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3 text-sm text-[color:var(--a)]"
          role="status"
        >
          This block is using catalog fallback questions — regenerate the knowledge check for this
          module.
        </p>
      ) : null}

      <header className="mb-7">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          Checkpoint
        </p>
        <h2 className="mt-2 text-[1.65rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]">
          {title}
        </h2>
        {!fromPlaceholder ? (
          <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">
            Five questions on what you just learned — answer each one correctly before you continue to
            the voice check.
            {rematchNonce > 0
              ? ' Rematch mode: these are alternate questions from the same lesson points.'
              : ''}
          </p>
        ) : null}
      </header>

      {!fromPlaceholder ? (
        <SequentialCheckpointSessionView
          key={`kc-session-${rematchNonce}`}
          session={displaySession}
          onPassed={handlePassed}
          maxItems={MIN_ITEMS}
          density="page"
          timed
          attemptSeed={rematchNonce}
        />
      ) : showAdminFallbackUi ? (
        <SequentialCheckpointSessionView
          key={`kc-session-admin-${rematchNonce}`}
          session={displaySession}
          onPassed={handlePassed}
          showAdminFallbackWarning
          maxItems={MIN_ITEMS}
          density="page"
          timed
          attemptSeed={rematchNonce}
        />
      ) : null}
    </div>
  );
}