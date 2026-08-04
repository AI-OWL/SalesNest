'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';
import { TutorChat } from '../screens/TutorChat';
import { SayThisNotThat } from '../components/SayThisNotThat';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { useTutorSessionXpStore } from './tutorSessionXp';
import { useBlockNarration } from './useBlockNarration';
import { resolveTutorReadSections } from './tutorReadSections';
import {
  CoachApplyCheck,
  CoachDock,
  CoachNarrationController,
  CoachTranscriptPanel,
  COACH_LANE_WIDTH,
  COACH_PANEL_WIDTH,
  expandSpokenBeatsWithBody,
  prefetchCoachBeat,
  spokenClosingTeasesApply,
  stopCoachSpeech,
  unlockCoachAudio,
} from './coach';
const fontApp = 'var(--font-app)';

export interface TutorReadShellProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
  blockId?: string;
  blockType: string;
  rawContent?: Record<string, unknown>;
  /** DB hatch_module_content_blocks.title — title fallback. */
  blockTitle?: string | null;
  /**
   * Next screen type in the module flow (e.g. checkpoint_fill_blank).
   * When set, coach can skip the inline apply-check and point to Continue.
   */
  nextScreenType?: string | null;
  /**
   * Register Continue / Back handlers so the lesson ActionBar advances
   * sections inside this block before leaving the block.
   */
  onRegisterTutorNav?: (
    handlers: {
      onContinue: () => 'consumed' | 'done';
      onBack: () => 'consumed' | 'done';
    } | null,
  ) => void;
}

function momentsToNarrationText(
  heading: string | undefined,
  moments: StandardReadMoment[],
): string {
  const parts = heading ? [heading] : [];
  for (const m of moments) {
    if (m.label) parts.push(m.label);
    parts.push(m.text);
    if (m.caption) parts.push(m.caption);
  }
  return parts.filter(Boolean).join('. ');
}

function PointMomentBlock({
  moment,
  large,
}: {
  moment: StandardReadMoment;
  large?: boolean;
}) {
  const label = moment.label?.trim();
  return (
    <div className={large ? 'space-y-3' : 'space-y-2'}>
      {label ? (
        <p
          className={cn(
            'text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]',
            large && 'text-xs',
          )}
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, {
        className: large
          ? 'text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]'
          : 'text-[15px] leading-relaxed text-[color:var(--t1)]',
        style: { fontFamily: fontApp },
      })}
      {moment.caption ? (
        <p
          className={cn(
            'leading-relaxed text-[color:var(--t2)]',
            large ? 'text-[15px]' : 'text-[13px]',
          )}
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </div>
  );
}

function TutorSectionBody({
  section,
  large,
}: {
  section: {
    moments: StandardReadMoment[];
    goodBad?: { good: string; bad?: string };
  };
  large?: boolean;
}) {
  const points = section.moments.filter((m) => m.kind === 'point');
  const avoids = section.moments.filter((m) => m.kind === 'avoid');
  const quotes = section.moments.filter((m) => m.kind === 'quote');

  return (
    <div className={cn('space-y-6', large && 'space-y-8')}>
      {points.map((m, j) => (
        <PointMomentBlock key={`p-${j}`} moment={m} large={large} />
      ))}

      {section.goodBad?.good ? (
        <SayThisNotThat good={section.goodBad.good} bad={section.goodBad.bad} />
      ) : null}

      {!section.goodBad?.good &&
        quotes.map((q, i) => (
          <SayThisNotThat
            key={`q-${i}`}
            good={q.text}
            bad={avoids[i]?.text}
            goodLabel={q.label || 'Say this'}
            badLabel={avoids[i]?.label || 'Not this'}
          />
        ))}

      {!section.goodBad?.good &&
        avoids.slice(quotes.length).map((a, i) => (
          <SayThisNotThat key={`a-${i}`} good="" bad={a.text} badLabel={a.label || 'Not this'} />
        ))}
    </div>
  );
}

/**
 * Tutor-read shell — one section per screen, Continue paginates.
 * When spokenBeats are present (new courses), uses sandbox-matched coach player.
 */
export function TutorReadShell({
  payload,
  onComplete,
  variant = 'learner',
  moduleId,
  blockId,
  blockType,
  rawContent = {},
  blockTitle,
  nextScreenType = null,
  onRegisterTutorNav,
}: TutorReadShellProps) {
  const { blockTitle: title, sections } = useMemo(
    () => resolveTutorReadSections(payload, rawContent, blockTitle),
    [payload, rawContent, blockTitle],
  );

  const [sectionIndex, setSectionIndex] = useState(0);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorMounted, setTutorMounted] = useState(false);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [applyDone, setApplyDone] = useState(false);
  /** Freeze dock pulse before this shell is unmounted by screen-flow AnimatePresence. */
  const [shellExiting, setShellExiting] = useState(false);

  const section = sections[Math.min(sectionIndex, Math.max(sections.length - 1, 0))];

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);

  const completedRef = useRef(false);

  const spokenBeats = useMemo(() => {
    const stored = (section?.spokenBeats ?? [])
      .map((b) => b.trim())
      .filter(Boolean);
    const bodyParts = (section?.moments ?? [])
      .map((m) =>
        [m.label, m.text, m.caption]
          .map((x) => (x || '').trim())
          .filter(Boolean)
          .join('. '),
      )
      .filter(Boolean);
    if (section?.goodBad?.good) {
      bodyParts.push(section.goodBad.good);
      if (section.goodBad.bad) bodyParts.push(section.goodBad.bad);
    }
    const bodyText = bodyParts.join(' ');
    // Repair bookend-only beats (opening + closing) by inserting on-screen body.
    return expandSpokenBeatsWithBody(stored, bodyText);
  }, [section]);

  const useCoachPlayer = variant === 'learner' && spokenBeats.length >= 2;
  const nextIsCheckpoint = Boolean(
    nextScreenType && String(nextScreenType).startsWith('checkpoint_'),
  );
  const isLastSection = sectionIndex >= sections.length - 1;
  const needsInlineApply =
    useCoachPlayer &&
    isLastSection &&
    !nextIsCheckpoint &&
    spokenClosingTeasesApply(spokenBeats);

  const applyChoices = useMemo(() => {
    const labels = (section?.moments ?? [])
      .map((m) => (m.label || '').trim())
      .filter(Boolean);
    return Array.from(new Set(labels));
  }, [section]);

  const applyPrompt = useMemo(() => {
    const closing = spokenBeats[spokenBeats.length - 1]?.trim();
    if (closing && spokenClosingTeasesApply([closing])) return closing;
    return 'Quick check — what will you carry into your next conversation?';
  }, [spokenBeats]);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    setSectionIndex(0);
    completedRef.current = false;
    setTutorOpen(false);
    setTutorMounted(false);
    setApplyDone(false);
    setShellExiting(false);
    stopCoachSpeech();
  }, [blockId, blockType]);

  useEffect(() => {
    if (tutorOpen) {
      setTutorMounted(true);
      return;
    }
    const t = window.setTimeout(() => setTutorMounted(false), 200);
    return () => window.clearTimeout(t);
  }, [tutorOpen]);

  const narrationText = useMemo(
    () =>
      momentsToNarrationText(
        section?.heading || title,
        section?.moments ?? [],
      ),
    [section, title],
  );

  const narrationAllowed = variant === 'learner' && narrationEnabled;

  // Legacy pilot path (no spokenBeats): browser speechSynthesis.
  useBlockNarration(
    useCoachPlayer ? '' : narrationText,
    useCoachPlayer ? false : narrationAllowed,
  );

  const beatsKey = spokenBeats.join('\u0001');

  useEffect(() => {
    stopCoachSpeech();
    setSpeechError(null);
    if (!useCoachPlayer) {
      setActiveBeatIndex(-1);
      setVisibleCount(0);
      return;
    }
    setActiveBeatIndex(0);
    setVisibleCount(1);
    if (narrationAllowed && spokenBeats[0]) {
      prefetchCoachBeat(spokenBeats[0]);
      if (spokenBeats[1]) prefetchCoachBeat(spokenBeats[1]);
    }
  }, [beatsKey, useCoachPlayer, sectionIndex, narrationAllowed, spokenBeats]);

  // Silent mode: advance bubbles when narration is off
  useEffect(() => {
    if (!useCoachPlayer || narrationAllowed) return;
    if (visibleCount >= spokenBeats.length) return;
    const t = window.setTimeout(() => {
      setActiveBeatIndex((i) => Math.min(i + 1, spokenBeats.length - 1));
      setVisibleCount((c) => Math.min(c + 1, spokenBeats.length));
    }, 1400);
    return () => window.clearTimeout(t);
  }, [useCoachPlayer, narrationAllowed, visibleCount, spokenBeats.length]);

  const handleSpeakingProgress = useCallback((index: number) => {
    setActiveBeatIndex(index);
    setVisibleCount(index + 1);
  }, []);

  useEffect(() => {
    if (variant === 'admin') {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    // Inline apply-check must be finished before Continue unlocks.
    if (needsInlineApply && !applyDone) return;
    onComplete();
  }, [variant, onComplete, blockId, needsInlineApply, applyDone]);

  const handleApplyComplete = useCallback(() => {
    setApplyDone(true);
    awardCheckpointXp();
  }, [awardCheckpointXp]);

  const advanceSection = useCallback((): 'consumed' | 'done' => {
    unlockCoachAudio();
    stopCoachSpeech();
    if (sectionIndex < sections.length - 1) {
      setSectionIndex((i) => i + 1);
      return 'consumed';
    }
    if (needsInlineApply && !applyDone) {
      // Keep the learner on this page until they tap a quick-check choice.
      if (typeof document !== 'undefined') {
        document
          .querySelector('[data-coach-apply-check]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return 'consumed';
    }
    // Stop pulse before parent AnimatePresence begins exiting this tree.
    setShellExiting(true);
    return 'done';
  }, [sectionIndex, sections.length, needsInlineApply, applyDone]);

  const retreatSection = useCallback((): 'consumed' | 'done' => {
    if (sectionIndex > 0) {
      setSectionIndex((i) => i - 1);
      return 'consumed';
    }
    return 'done';
  }, [sectionIndex]);

  useEffect(() => {
    if (!onRegisterTutorNav) return;
    onRegisterTutorNav({
      onContinue: advanceSection,
      onBack: retreatSection,
    });
    return () => onRegisterTutorNav(null);
  }, [onRegisterTutorNav, advanceSection, retreatSection]);

  const displayHeading = section?.heading || title;
  const tutorResetKey = `${blockId ?? blockType}-${sectionIndex}`;

  // ── Coach player path (sandbox-matched layout) ──────────────────────────
  if (useCoachPlayer) {
    return (
      <div
        className="relative flex min-h-0 flex-1 flex-col"
        data-tutor-coach-shell
        data-tutor-module-id={moduleId || undefined}
        data-tutor-block-id={blockId || undefined}
        style={{ fontFamily: fontApp }}
        onPointerDownCapture={unlockCoachAudio}
        onKeyDownCapture={unlockCoachAudio}
      >
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            className={cn(
              'h-full shrink-0 overflow-hidden',
              'transition-[width] duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)]',
            )}
            style={{ width: tutorOpen ? COACH_PANEL_WIDTH : 0 }}
            aria-hidden={!tutorOpen}
          >
            {tutorMounted ? (
              <div className="h-full" style={{ width: COACH_PANEL_WIDTH }}>
                <CoachTranscriptPanel
                  resetKey={tutorResetKey}
                  moduleId={moduleId}
                  blockId={blockId}
                  sectionHeading={section?.heading || displayHeading}
                  onClose={() => setTutorOpen(false)}
                  voiceBeats={spokenBeats}
                  activeBeatIndex={activeBeatIndex}
                />
              </div>
            ) : null}
          </div>

          {/* Reserved coach lane — keeps lesson text off the floating dock */}
          {!tutorOpen ? (
            <div
              className="relative hidden h-full shrink-0 sm:block"
              style={{ width: COACH_LANE_WIDTH }}
              data-tutor-coach-lane
              aria-hidden
            />
          ) : null}

          <main
            key={`${blockId}-${sectionIndex}`}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
          >
            <article
              className={cn(
                /* Content sits in the right column; coach lane owns the left */
                'mr-auto w-full max-w-[640px] flex-1 bg-transparent',
                'px-6 pb-8 pt-4 sm:px-10 sm:pb-10 sm:pt-6 lg:px-12 lg:pb-12 lg:pt-8',
                /* Mobile: keep clearance under floating dock */
                'max-sm:pb-36',
              )}
            >
              <header className="mb-7">
                {sections.length > 1 ? (
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
                    {sectionIndex + 1} of {sections.length}
                  </p>
                ) : null}
                <h1 className="text-[1.65rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]">
                  {renderInlineMarkup(displayHeading.replace(/^#{1,2}\s+/, ''))}
                </h1>
              </header>

              {section ? <TutorSectionBody section={section} large /> : null}

              {needsInlineApply ? (
                <CoachApplyCheck
                  prompt={applyPrompt}
                  choices={applyChoices}
                  moduleId={moduleId}
                  onComplete={handleApplyComplete}
                />
              ) : null}

              {nextIsCheckpoint && isLastSection ? (
                <p className="mt-10 text-sm font-medium text-[color:var(--t2)]">
                  Next up — a quick check. Tap Continue when you&apos;re ready.
                </p>
              ) : null}

              <div className="min-h-[4rem]" aria-hidden />
            </article>
          </main>

          <CoachNarrationController
            beats={spokenBeats}
            narrationOn={narrationAllowed}
            onSpeakingProgress={handleSpeakingProgress}
            onError={setSpeechError}
          />

          {/* Single dock (all breakpoints) — avoids duplicate Framer layoutIds */}
          {!tutorOpen ? (
            <CoachDock
              beats={spokenBeats}
              activeBeatIndex={activeBeatIndex}
              speechError={speechError}
              pulse={!shellExiting}
              onOpenChat={() => {
                unlockCoachAudio();
                setTutorMounted(true);
                setTutorOpen(true);
              }}
            />
          ) : null}
        </div>
      </div>
    );
  }

  // ── Legacy pilot path (no spokenBeats) ──────────────────────────────────
  return (
    <motion.div
      key={`${blockId}-${sectionIndex}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      data-tutor-module-id={moduleId || undefined}
      data-tutor-block-id={blockId || undefined}
      className={cn(
        'flex w-full shrink-0 flex-col items-center px-6 pt-6',
        variant === 'learner' ? 'pb-28' : 'pb-6',
      )}
      style={{ fontFamily: fontApp }}
    >
      <article className="w-full max-w-2xl rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6 shadow-[0_8px_28px_hsl(var(--foreground)/0.04)] sm:p-8">
        <header className="mb-6 border-b border-[color:var(--line2)] pb-5">
          {sections.length > 1 ? (
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
              {sectionIndex + 1} of {sections.length}
            </p>
          ) : null}
          <h1 className="text-[1.5rem] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.75rem]">
            {renderInlineMarkup(displayHeading.replace(/^#{1,2}\s+/, ''))}
          </h1>
        </header>

        {section ? <TutorSectionBody section={section} /> : null}
      </article>

      {variant === 'learner' && moduleId && blockId ? (
        <TutorChat moduleId={moduleId} blockId={blockId} />
      ) : null}
    </motion.div>
  );
}
