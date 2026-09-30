'use client';

/**
 * Sandbox-only tutor-read layout for /mockcourse.
 * Full-width main lesson + on-demand tutor chat overlay + settings popover.
 * Production TutorReadShell (Objection Handling pilot) is untouched.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StandardReadMoment, StandardReadPayload } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes';
import {
  renderInlineMarkup,
  renderStyledBlock,
} from '@/features/hatch-course-rooms/screenFlow/renderInlineMarkup';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { useTutorSessionXpStore } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorSessionXp';
import { WhatsNextCheckpoint } from '@/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/WhatsNextCheckpoint';
import {
  RateYourGutCheckpoint,
  type GutChoice,
} from '@/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/RateYourGutCheckpoint';
import { SpotTheShiftCheckpoint } from '@/features/hatch-course-rooms/screenFlow/tutorShell/checkpoints/SpotTheShiftCheckpoint';
import { resolveTutorReadSections } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import { resolveSandboxSectionCheckpoint } from './sandboxCheckpoints';
import { FillInTheBlankCheckpoint } from './checkpoints/FillInTheBlankCheckpoint';
import { TrafficLightCheckpoint } from './checkpoints/TrafficLightCheckpoint';
import { PredictThenRevealCheckpoint } from './checkpoints/PredictThenRevealCheckpoint';
import { TuneTheLineSliderCheckpoint } from './checkpoints/TuneTheLineSliderCheckpoint';
import { BuildTheResponseCheckpoint } from './checkpoints/BuildTheResponseCheckpoint';
import { CircleTheCategoryCheckpoint } from './checkpoints/CircleTheCategoryCheckpoint';
import { RankByPriorityCheckpoint } from './checkpoints/RankByPriorityCheckpoint';
import {
  SandboxTutorChatPanel,
} from './SandboxTutorChatPanel';
import { SANDBOX_TUTOR_PANEL_WIDTH } from './sandboxLayoutConstants';
import { SandboxSettingsPopover } from './SandboxSettingsPopover';
import { SandboxCheckpointHost } from './SandboxCheckpointHost';
import { SANDBOX_MOTION } from './sandboxMotion';
import { useSandboxSpokenScript } from './useSandboxSpokenScript';
import {
  TutorAvatar,
  type TutorAvatarState,
} from '@/features/hatch-course-rooms/screenFlow/tutorShell/coach';
import { SandboxTutorCoachDock } from './SandboxTutorCoachDock';
import { SandboxNarrationController } from './SandboxNarrationController';
import {
  prefetchSandboxBeat,
  stopSandboxSpeech,
  unlockSandboxAudio,
} from './sandboxSpeakBeats';
import styles from './sandboxLayout.module.css';

const fontApp = 'var(--font-app)';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Pull heading/body/items from authored sandbox section for spoken-script generation. */
function extractSandboxSectionSource(
  rawContent: Record<string, unknown>,
  sectionIndex: number,
  fallbackHeading: string,
  fallbackBody: string,
): { heading: string; body: string; items: string[]; lessonTitle: string } {
  const lessonTitle = String(rawContent.title || rawContent.lessonLabel || '').trim();
  const sections = Array.isArray(rawContent.sections) ? rawContent.sections : [];
  const row = asRecord(sections[sectionIndex]);
  const heading =
    typeof row.heading === 'string' && row.heading.trim()
      ? row.heading.trim()
      : fallbackHeading;
  const body =
    typeof row.body === 'string' && row.body.trim()
      ? row.body.trim()
      : fallbackBody;
  const items = Array.isArray(row.items)
    ? row.items.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
    : [];
  return { heading, body, items, lessonTitle };
}

export interface SandboxTutorReadShellProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
  blockId?: string;
  blockType: string;
  rawContent?: Record<string, unknown>;
  blockTitle?: string | null;
  lessonPicker?: {
    value: number;
    options: { id: string; label: string }[];
    onChange: (index: number) => void;
  };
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
    if (m.caption && m.kind !== 'point') parts.push(m.caption);
  }
  return parts.filter(Boolean).join('. ');
}

function SandboxPointMomentBlock({ moment }: { moment: StandardReadMoment }) {
  const label = moment.label?.trim();
  return (
    <div className="space-y-3">
      {label ? (
        <p
          className="text-base font-semibold text-[color:var(--blue)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, {
        style: { fontFamily: fontApp, fontSize: '1.125rem', lineHeight: 1.75 },
      })}
    </div>
  );
}

function SandboxTopXpBadge({ xp }: { xp: number }) {
  const prevXp = useRef(xp);
  const displayRef = useRef(xp);
  const [displayXp, setDisplayXp] = useState(xp);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (xp === prevXp.current) return;
    const from = displayRef.current;
    const to = xp;
    const rising = to > prevXp.current;
    prevXp.current = xp;

    if (!rising) {
      displayRef.current = to;
      setDisplayXp(to);
      return;
    }

    setPulse(true);
    const pulseId = window.setTimeout(() => setPulse(false), 420);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / SANDBOX_MOTION.xpCountMs);
      const eased = 1 - (1 - t) * (1 - t);
      const next = Math.round(from + (to - from) * eased);
      displayRef.current = next;
      setDisplayXp(next);
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        displayRef.current = to;
        setDisplayXp(to);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(pulseId);
      cancelAnimationFrame(raf);
    };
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
      XP {displayXp}
    </motion.div>
  );
}

function SandboxSectionProgress({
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
        className="flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t2)]"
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

export function SandboxTutorReadShell({
  payload,
  onComplete,
  variant = 'learner',
  moduleId,
  blockId,
  blockType,
  rawContent = {},
  blockTitle,
  lessonPicker,
  onRegisterTutorNav,
}: SandboxTutorReadShellProps) {
  const { blockTitle: title, sections } = useMemo(
    () => resolveTutorReadSections(payload, rawContent, blockTitle),
    [payload, rawContent, blockTitle],
  );

  const [sectionIndex, setSectionIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  /** Keep panel mounted briefly on close so width can animate to 0 without a pop. */
  const [tutorMounted, setTutorMounted] = useState(false);
  /** Coach beat reveal index (driven by Play voice or silent timer). */
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const section = sections[Math.min(sectionIndex, Math.max(sections.length - 1, 0))];
  const checkpoint = useMemo(
    () =>
      section
        ? resolveSandboxSectionCheckpoint(
            blockType,
            sectionIndex,
            section,
            sections,
            rawContent,
          )
        : null,
    [blockType, sectionIndex, section, sections, rawContent],
  );

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const xp = useTutorSessionXpStore((s) => s.xp);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const awardCheckpointXp = useTutorSessionXpStore((s) => s.awardCheckpointXp);

  const [gutChoice, setGutChoice] = useState<GutChoice | null>(null);
  const [gutTipVisible, setGutTipVisible] = useState(false);
  const [avatarState, setAvatarState] = useState<TutorAvatarState>('idle');
  const [avatarReactionKey, setAvatarReactionKey] = useState(0);
  const awardedRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    setSectionIndex(0);
    setGutChoice(null);
    setGutTipVisible(false);
    setAvatarState('idle');
    setAvatarReactionKey(0);
    awardedRef.current = false;
    completedRef.current = false;
    setSettingsOpen(false);
    setTutorOpen(false);
    setTutorMounted(false);
    stopSandboxSpeech();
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
    setGutTipVisible(false);
    awardedRef.current = false;
  }, [sectionIndex]);

  useEffect(() => {
    if (!gutChoice) {
      setGutTipVisible(false);
      return;
    }
    setGutTipVisible(false);
    const t = window.setTimeout(
      () => setGutTipVisible(true),
      SANDBOX_MOTION.revealPauseMs,
    );
    return () => window.clearTimeout(t);
  }, [gutChoice]);

  const narrationText = useMemo(
    () => momentsToNarrationText(section?.heading || title, section?.moments ?? []),
    [section, title],
  );

  const sectionSource = useMemo(() => {
    const fallbackBody = (section?.moments ?? [])
      .map((m) => m.text)
      .filter(Boolean)
      .join(' ');
    return extractSandboxSectionSource(
      rawContent,
      sectionIndex,
      section?.heading || title || '',
      fallbackBody,
    );
  }, [rawContent, sectionIndex, section, title]);

  const spokenInput = useMemo(
    () =>
      sectionSource.body
        ? {
            lessonId: blockId || blockType,
            lessonTitle: sectionSource.lessonTitle || title || undefined,
            sectionIndex,
            heading: sectionSource.heading,
            body: sectionSource.body,
            items: sectionSource.items,
          }
        : null,
    [blockId, blockType, sectionIndex, sectionSource, title],
  );

  const {
    beats: spokenBeats,
    status: spokenStatus,
  } = useSandboxSpokenScript(spokenInput);

  const narrationBeats = useMemo(() => {
    if (spokenBeats.length >= 2) return spokenBeats;
    return narrationText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [spokenBeats, narrationText]);

  const narrationAllowed =
    variant === 'learner' &&
    narrationEnabled &&
    spokenStatus !== 'loading' &&
    (checkpoint?.kind !== 'rate-your-gut' || gutChoice != null);

  const hasBeatThread =
    variant === 'learner' &&
    narrationBeats.length >= 2 &&
    spokenStatus !== 'loading';

  const beatsKey = narrationBeats.join('\u0001');

  // Reset beat reveal on section / beat-set change
  useEffect(() => {
    stopSandboxSpeech();
    if (!hasBeatThread) {
      setActiveBeatIndex(-1);
      setVisibleCount(0);
      return;
    }
    setActiveBeatIndex(0);
    setVisibleCount(1);
    // Prefetch first beat so auto-start has less wait
    if (narrationAllowed && narrationBeats[0]) {
      prefetchSandboxBeat(narrationBeats[0]);
    }
  }, [beatsKey, hasBeatThread, sectionIndex, narrationAllowed, narrationBeats]);

  // Silent mode: auto-advance current bubble when narration is off
  useEffect(() => {
    if (!hasBeatThread || narrationAllowed) return;
    if (visibleCount >= narrationBeats.length) return;
    const t = window.setTimeout(() => {
      setActiveBeatIndex((i) => Math.min(i + 1, narrationBeats.length - 1));
      setVisibleCount((c) => Math.min(c + 1, narrationBeats.length));
    }, 2400);
    return () => window.clearTimeout(t);
  }, [hasBeatThread, narrationAllowed, visibleCount, narrationBeats.length]);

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

  const handleAvatarOutcome = useCallback((result: 'correct' | 'wrong') => {
    // Framing TTS leaves isTalking true; triggers are ignored until it's cleared.
    stopSandboxSpeech();
    setAvatarState(result);
    setAvatarReactionKey((k) => k + 1);
  }, []);

  const handleGutComplete = useCallback(
    (choice: GutChoice) => {
      setGutChoice(choice);
      handleAvatarOutcome('correct');
      handleCheckpointComplete();
    },
    [handleCheckpointComplete, handleAvatarOutcome],
  );

  const advanceSection = useCallback((): 'consumed' | 'done' => {
    unlockSandboxAudio();
    stopSandboxSpeech();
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

  // Always show the read-block paragraph; coach beats are an overlay at the avatar.
  const showBody =
    checkpoint?.kind !== 'rate-your-gut' || gutChoice != null || variant === 'admin';

  const displayHeading = section?.heading || title;

  const tutorResetKey = `${blockId ?? blockType}-${sectionIndex}`;

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      data-sandbox-tutor-shell
      data-tutor-module-id={moduleId || undefined}
      data-tutor-block-id={blockId || undefined}
      style={{ fontFamily: fontApp }}
      onPointerDownCapture={unlockSandboxAudio}
      onKeyDownCapture={unlockSandboxAudio}
    >
      {/* TOP BAR — settings trigger, lesson switcher, progress, XP */}
      <header className="sticky top-0 z-40 flex shrink-0 flex-wrap items-center gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3 sm:px-6">
        <SandboxSettingsPopover open={settingsOpen} onOpenChange={setSettingsOpen} />

        {lessonPicker ? (
          <select
            className="min-w-0 max-w-[min(100%,320px)] flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sm text-[color:var(--t1)] sm:flex-none sm:min-w-[240px]"
            value={lessonPicker.value}
            onChange={(e) => lessonPicker.onChange(Number(e.target.value))}
            aria-label="Sandbox lesson"
          >
            {lessonPicker.options.map((opt, i) => (
              <option key={opt.id} value={i}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : null}

        <div className="ml-auto flex items-center gap-3">
          <SandboxSectionProgress
            sectionIndex={sectionIndex}
            sectionsLength={sections.length}
          />
          <SandboxTopXpBadge xp={xp} />
        </div>
      </header>

      {/* BODY — panel reserves left width; matching right pad keeps content viewport-centered */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className={cn(
            'h-full shrink-0 overflow-hidden',
            'transition-[width] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;',
            tutorOpen ? 'border-r border-[color:var(--line2)]' : 'border-r border-transparent',
          )}
          style={{ width: tutorOpen ? SANDBOX_TUTOR_PANEL_WIDTH : 0 }}
          aria-hidden={!tutorOpen}
        >
          {/* Keep panel mounted while open so width clip feels continuous */}
          {tutorMounted ? (
            <div
              className="h-full"
              style={{ width: SANDBOX_TUTOR_PANEL_WIDTH }}
            >
              <SandboxTutorChatPanel
                resetKey={tutorResetKey}
                sectionHeading={section?.heading || displayHeading}
                onClose={() => setTutorOpen(false)}
                voiceBeats={hasBeatThread ? narrationBeats : []}
                activeBeatIndex={activeBeatIndex}
              />
            </div>
          ) : null}
        </div>

        <main
          key={`${blockId}-${sectionIndex}`}
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto',
            'transition-[padding] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;',
          )}
          style={{ paddingRight: tutorOpen ? SANDBOX_TUTOR_PANEL_WIDTH : 0 }}
        >
          <article
            className={cn(
              'mx-auto w-full max-w-[640px] flex-1 bg-transparent',
              'px-6 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24',
              'pb-8 sm:pb-10 lg:pb-12',
              styles.mainArticle,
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
            <SandboxCheckpointHost className="mb-8 space-y-4">
              <RateYourGutCheckpoint
                onComplete={handleGutComplete}
                variant={variant}
                selected={gutChoice}
              />
              {gutChoice && gutTipVisible ? (
                <motion.p
                  className="text-lg leading-relaxed text-[color:var(--t2)]"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                >
                  {gutChoice === 'not-sure'
                    ? "Fair — here are concrete moves so you don't have to wing it."
                    : 'Good baseline — use these tips to stay sharp when it gets messy.'}
                </motion.p>
              ) : gutChoice ? (
                <p className="text-lg leading-relaxed text-[color:var(--t2)] opacity-0" aria-hidden>
                  …
                </p>
              ) : (
                <p className="text-lg leading-relaxed text-[color:var(--t2)]">
                  Tap one — then we&apos;ll show the tip for this page.
                </p>
              )}
            </SandboxCheckpointHost>
          ) : null}

          {showBody ? (
            <div className="space-y-8">
              {(section?.moments ?? []).map((m, j) => (
                <SandboxPointMomentBlock key={`m-${j}`} moment={m} />
              ))}
            </div>
          ) : null}

          {/* Spacer so checkpoints don't sit under the floating coach dock */}
          {hasBeatThread ? <div className="min-h-[12rem]" aria-hidden /> : null}

          {checkpoint?.kind === 'whats-next' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <WhatsNextCheckpoint
                items={checkpoint.items}
                label={checkpoint.label}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'spot-the-shift' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <SpotTheShiftCheckpoint
                quote={checkpoint.quote}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'fill-in-the-blank' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <FillInTheBlankCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'traffic-light' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <TrafficLightCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'predict-then-reveal' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <PredictThenRevealCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'tune-the-line' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <TuneTheLineSliderCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'build-the-response' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <BuildTheResponseCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'circle-the-category' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <CircleTheCategoryCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}

          {checkpoint?.kind === 'rank-by-priority' && variant === 'learner' ? (
            <SandboxCheckpointHost className="mt-10">
              <RankByPriorityCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                onOutcome={handleAvatarOutcome}
                variant={variant}
              />
            </SandboxCheckpointHost>
          ) : null}
          </article>
        </main>

        {hasBeatThread ? (
          <SandboxNarrationController
            beats={narrationBeats}
            narrationOn={narrationAllowed}
            onSpeakingProgress={handleSpeakingProgress}
            onError={setSpeechError}
            onNarrationStart={() =>
              setAvatarState((s) =>
                s === 'wrong' || s === 'correct' ? s : 'talking',
              )
            }
            onNarrationEnd={() =>
              setAvatarState((s) =>
                s === 'correct' || s === 'wrong' ? s : 'idle',
              )
            }
          />
        ) : null}

        {!tutorOpen ? (
          hasBeatThread ? (
            <SandboxTutorCoachDock
              beats={narrationBeats}
              activeBeatIndex={activeBeatIndex}
              speechError={speechError}
              avatarState={avatarState}
              avatarReactionKey={avatarReactionKey}
              onCelebrateComplete={() => setAvatarState('idle')}
              onOpenChat={() => {
                unlockSandboxAudio();
                setTutorMounted(true);
                setTutorOpen(true);
              }}
            />
          ) : (
            <div className="pointer-events-none absolute bottom-5 left-4 z-30 sm:left-6">
              <TutorAvatar
                state={avatarState}
                reactionKey={avatarReactionKey}
                size="sm"
                className="pointer-events-auto"
                onCelebrateComplete={() => setAvatarState('idle')}
                onClick={() => {
                  unlockSandboxAudio();
                  setTutorMounted(true);
                  setTutorOpen(true);
                }}
              />
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
