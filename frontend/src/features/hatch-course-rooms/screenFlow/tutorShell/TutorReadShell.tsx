'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';
import { NarrationToggle } from '../interactions/NarrationToggle';
import { TutorChat } from '../screens/TutorChat';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { resolveSectionCheckpoint } from './objectionCheckpoints';
import { useTutorSessionXpStore } from './tutorSessionXp';
import { useBlockNarration } from './useBlockNarration';
import { WhatsNextCheckpoint } from './checkpoints/WhatsNextCheckpoint';
import {
  RateYourGutCheckpoint,
  type GutChoice,
} from './checkpoints/RateYourGutCheckpoint';
import { SpotTheShiftCheckpoint } from './checkpoints/SpotTheShiftCheckpoint';
import { resolveTutorReadSections } from './tutorReadSections';
import {
  CoachDock,
  CoachNarrationController,
  CoachSettingsPopover,
  CoachTranscriptPanel,
  COACH_PANEL_WIDTH,
  prefetchCoachBeat,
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
            'font-semibold text-[color:var(--blue)]',
            large ? 'text-base' : 'text-sm',
          )}
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, {
        style: large
          ? { fontFamily: fontApp, fontSize: '1.125rem', lineHeight: 1.75 }
          : { fontFamily: fontApp },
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

/** Session XP chip — brief pulse when the value increases. */
function TutorXpBadge({ xp }: { xp: number }) {
  const prevXp = useRef(xp);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (xp > prevXp.current) {
      setPulse(true);
      const id = window.setTimeout(() => setPulse(false), 420);
      prevXp.current = xp;
      return () => window.clearTimeout(id);
    }
    prevXp.current = xp;
  }, [xp]);

  return (
    <motion.div
      className={cn(
        'shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors duration-300',
        pulse
          ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)] shadow-[0_0_12px_color-mix(in_oklab,var(--blue)_35%,transparent)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
      )}
      animate={pulse ? { scale: [1, 1.1, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      aria-live="polite"
    >
      XP {xp}
    </motion.div>
  );
}

function SectionProgress({
  sectionIndex,
  sectionsLength,
}: {
  sectionIndex: number;
  sectionsLength: number;
}) {
  if (sectionsLength <= 1) return null;
  return (
    <AnimatePresence mode="wait">
      <motion.p
        key={sectionIndex}
        className="flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)]"
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 4 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
      >
        {sectionIndex > 0 ? (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.05 }}
            className="inline-flex text-[color:var(--blue)]"
            aria-hidden
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </motion.span>
        ) : null}
        {sectionIndex + 1}/{sectionsLength} sections in this lesson
      </motion.p>
    </AnimatePresence>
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
  onRegisterTutorNav,
}: TutorReadShellProps) {
  const { blockTitle: title, sections } = useMemo(
    () => resolveTutorReadSections(payload, rawContent, blockTitle),
    [payload, rawContent, blockTitle],
  );

  const [sectionIndex, setSectionIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorMounted, setTutorMounted] = useState(false);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const section = sections[Math.min(sectionIndex, Math.max(sections.length - 1, 0))];
  const checkpoint = useMemo(
    () =>
      section
        ? resolveSectionCheckpoint(blockType, sectionIndex, section, sections)
        : null,
    [blockType, sectionIndex, section, sections],
  );

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const xp = useTutorSessionXpStore((s) => s.xp);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);

  const [gutChoice, setGutChoice] = useState<GutChoice | null>(null);
  const awardedRef = useRef(false);
  const completedRef = useRef(false);

  const spokenBeats = useMemo(() => {
    const fromSection = section?.spokenBeats ?? [];
    return fromSection.map((b) => b.trim()).filter(Boolean);
  }, [section]);

  const useCoachPlayer = variant === 'learner' && spokenBeats.length >= 2;

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    setSectionIndex(0);
    setGutChoice(null);
    awardedRef.current = false;
    completedRef.current = false;
    setSettingsOpen(false);
    setTutorOpen(false);
    setTutorMounted(false);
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

  useEffect(() => {
    setGutChoice(null);
    awardedRef.current = false;
  }, [sectionIndex]);

  const narrationText = useMemo(
    () =>
      momentsToNarrationText(
        section?.heading || title,
        section?.moments ?? [],
      ),
    [section, title],
  );

  const narrationAllowed =
    variant === 'learner' &&
    narrationEnabled &&
    (checkpoint?.kind !== 'rate-your-gut' || gutChoice != null);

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
    }
  }, [beatsKey, useCoachPlayer, sectionIndex, narrationAllowed, spokenBeats]);

  // Silent mode: advance bubbles when narration is off
  useEffect(() => {
    if (!useCoachPlayer || narrationAllowed) return;
    if (visibleCount >= spokenBeats.length) return;
    const t = window.setTimeout(() => {
      setActiveBeatIndex((i) => Math.min(i + 1, spokenBeats.length - 1));
      setVisibleCount((c) => Math.min(c + 1, spokenBeats.length));
    }, 2400);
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
    onComplete();
  }, [variant, onComplete, blockId]);

  const handleCheckpointComplete = useCallback(() => {
    if (awardedRef.current) return;
    awardedRef.current = true;
    awardCheckpointXp();
  }, [awardCheckpointXp]);

  const handleGutComplete = useCallback(
    (choice: GutChoice) => {
      setGutChoice(choice);
      handleCheckpointComplete();
    },
    [handleCheckpointComplete],
  );

  const advanceSection = useCallback((): 'consumed' | 'done' => {
    unlockCoachAudio();
    stopCoachSpeech();
    if (
      variant === 'learner' &&
      checkpoint?.kind === 'rate-your-gut' &&
      gutChoice == null
    ) {
      return 'consumed';
    }
    if (sectionIndex < sections.length - 1) {
      setSectionIndex((i) => i + 1);
      return 'consumed';
    }
    return 'done';
  }, [variant, checkpoint, gutChoice, sectionIndex, sections.length]);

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

  const showBody =
    checkpoint?.kind !== 'rate-your-gut' || gutChoice != null || variant === 'admin';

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
        <header className="sticky top-0 z-40 flex shrink-0 flex-wrap items-center gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3 sm:px-6">
          <CoachSettingsPopover open={settingsOpen} onOpenChange={setSettingsOpen} />
          <div className="ml-auto flex items-center gap-3">
            <SectionProgress
              sectionIndex={sectionIndex}
              sectionsLength={sections.length}
            />
            <TutorXpBadge xp={xp} />
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <div
            className={cn(
              'h-full shrink-0 overflow-hidden',
              'transition-[width] duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)]',
              tutorOpen
                ? 'border-r border-[color:var(--line2)]'
                : 'border-r border-transparent',
            )}
            style={{ width: tutorOpen ? COACH_PANEL_WIDTH : 0 }}
            aria-hidden={!tutorOpen}
          >
            {tutorMounted && moduleId && blockId ? (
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

          <main
            key={`${blockId}-${sectionIndex}`}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
          >
            <article
              className={cn(
                'mx-auto w-full max-w-[880px] flex-1 bg-transparent',
                'px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12',
              )}
            >
              <header className="mb-8 pb-2">
                {title && section?.heading && title !== section.heading ? (
                  <p className="mb-2 text-sm font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    {title}
                  </p>
                ) : null}
                <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-[color:var(--t1)] sm:text-4xl lg:text-[2.75rem]">
                  {renderInlineMarkup(displayHeading.replace(/^#{1,2}\s+/, ''))}
                </h1>
              </header>

              {checkpoint?.kind === 'rate-your-gut' && variant === 'learner' ? (
                <div className="mb-8 space-y-4">
                  <RateYourGutCheckpoint
                    onComplete={handleGutComplete}
                    variant={variant}
                    selected={gutChoice}
                  />
                  {gutChoice ? (
                    <p className="text-lg leading-relaxed text-[color:var(--t2)]">
                      {gutChoice === 'not-sure'
                        ? "Fair — here are concrete moves so you don't have to wing it."
                        : 'Good baseline — use these tips to stay sharp when it gets messy.'}
                    </p>
                  ) : (
                    <p className="text-lg leading-relaxed text-[color:var(--t2)]">
                      Tap one — then we&apos;ll show the tip for this page.
                    </p>
                  )}
                </div>
              ) : null}

              {showBody ? (
                <div className="space-y-8">
                  {(section?.moments ?? []).map((m, j) => (
                    <PointMomentBlock key={`m-${j}`} moment={m} large />
                  ))}
                </div>
              ) : null}

              {/* Spacer so content doesn't sit under the floating coach dock */}
              <div className="min-h-[12rem]" aria-hidden />

              {checkpoint?.kind === 'whats-next' && variant === 'learner' ? (
                <div className="mt-10">
                  <WhatsNextCheckpoint
                    items={checkpoint.items}
                    label={checkpoint.label}
                    onComplete={handleCheckpointComplete}
                    variant={variant}
                  />
                </div>
              ) : null}

              {checkpoint?.kind === 'spot-the-shift' && variant === 'learner' ? (
                <div className="mt-10">
                  <SpotTheShiftCheckpoint
                    quote={checkpoint.quote}
                    onComplete={handleCheckpointComplete}
                    variant={variant}
                  />
                </div>
              ) : null}
            </article>
          </main>

          <CoachNarrationController
            beats={spokenBeats}
            narrationOn={narrationAllowed}
            onSpeakingProgress={handleSpeakingProgress}
            onError={setSpeechError}
          />

          {!tutorOpen ? (
            <CoachDock
              beats={spokenBeats}
              activeBeatIndex={activeBeatIndex}
              speechError={speechError}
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
  const sectionCounter =
    sections.length > 1
      ? `${sectionIndex + 1}/${sections.length} in this lesson`
      : null;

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
      <div className="mb-4 flex w-full max-w-4xl items-start justify-between gap-3">
        <NarrationToggle />
        <div className="flex flex-col items-end gap-1">
          <TutorXpBadge xp={xp} />
          {sectionCounter ? (
            <p className="text-[11px] font-medium text-[color:var(--t2)]">
              {sectionCounter}
            </p>
          ) : null}
        </div>
      </div>

      <article className="w-full max-w-4xl rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6 shadow-[0_8px_28px_hsl(var(--foreground)/0.04)] sm:p-8">
        <header className="mb-6 border-b border-[color:var(--line2)] pb-5">
          {title && section?.heading && title !== section.heading ? (
            <p className="text-sm font-medium text-[color:var(--t2)]">{title}</p>
          ) : null}
          <h1 className="text-2xl font-extrabold tracking-tight text-[color:var(--t1)] md:text-3xl">
            {renderInlineMarkup(displayHeading.replace(/^#{1,2}\s+/, ''))}
          </h1>
        </header>

        {checkpoint?.kind === 'rate-your-gut' && variant === 'learner' ? (
          <div className="mb-6 space-y-3">
            <RateYourGutCheckpoint
              onComplete={handleGutComplete}
              variant={variant}
              selected={gutChoice}
            />
            {gutChoice ? (
              <p className="text-sm text-[color:var(--t2)]">
                {gutChoice === 'not-sure'
                  ? "Fair — here are concrete moves so you don't have to wing it."
                  : 'Good baseline — use these tips to stay sharp when it gets messy.'}
              </p>
            ) : (
              <p className="text-sm text-[color:var(--t2)]">
                Tap one — then we&apos;ll show the tip for this page.
              </p>
            )}
          </div>
        ) : null}

        {showBody ? (
          <div className="space-y-6">
            {(section?.moments ?? []).map((m, j) => (
              <PointMomentBlock key={`m-${j}`} moment={m} />
            ))}
          </div>
        ) : null}

        {checkpoint?.kind === 'whats-next' && variant === 'learner' ? (
          <div className="mt-6">
            <WhatsNextCheckpoint
              items={checkpoint.items}
              label={checkpoint.label}
              onComplete={handleCheckpointComplete}
              variant={variant}
            />
          </div>
        ) : null}

        {checkpoint?.kind === 'spot-the-shift' && variant === 'learner' ? (
          <div className="mt-6">
            <SpotTheShiftCheckpoint
              quote={checkpoint.quote}
              onComplete={handleCheckpointComplete}
              variant={variant}
            />
          </div>
        ) : null}
      </article>

      {variant === 'learner' && moduleId && blockId ? (
        <TutorChat moduleId={moduleId} blockId={blockId} />
      ) : null}
    </motion.div>
  );
}
