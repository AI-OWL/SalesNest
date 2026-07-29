'use client';

/**
 * Sandbox-only tutor-read layout for /mockcourse.
 * Full-width main lesson + on-demand tutor chat overlay + settings popover.
 * Production TutorReadShell (Objection Handling pilot) is untouched.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { StandardReadMoment, StandardReadPayload } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes';
import {
  renderInlineMarkup,
  renderStyledBlock,
} from '@/features/hatch-course-rooms/screenFlow/renderInlineMarkup';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { useTutorSessionXpStore } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorSessionXp';
import { useBlockNarration } from '@/features/hatch-course-rooms/screenFlow/tutorShell/useBlockNarration';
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
import { RotaryDialCheckpoint } from './checkpoints/RotaryDialCheckpoint';
import { ConnectPairsCheckpoint } from './checkpoints/ConnectPairsCheckpoint';
import { BuildTheResponseCheckpoint } from './checkpoints/BuildTheResponseCheckpoint';
import { SpotTheFlawCheckpoint } from './checkpoints/SpotTheFlawCheckpoint';
import { CircleTheCategoryCheckpoint } from './checkpoints/CircleTheCategoryCheckpoint';
import { RankByPriorityCheckpoint } from './checkpoints/RankByPriorityCheckpoint';
import {
  SandboxTutorChatPanel,
} from './SandboxTutorChatPanel';
import { SANDBOX_TUTOR_PANEL_WIDTH } from './sandboxLayoutConstants';
import { SandboxTutorAvatarButton } from './SandboxTutorAvatar';
import { SandboxSettingsPopover } from './SandboxSettingsPopover';
import styles from './sandboxLayout.module.css';

const fontApp = 'var(--font-app)';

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
    if (m.caption) parts.push(m.caption);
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
      {moment.caption ? (
        <p
          className="text-[15px] leading-relaxed text-[color:var(--t2)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </div>
  );
}

function SandboxTopXpBadge({ xp }: { xp: number }) {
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
          ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
      )}
      animate={pulse ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      aria-live="polite"
    >
      XP {xp}
    </motion.div>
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
  const awardedRef = useRef(false);
  const completedRef = useRef(false);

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
    () => momentsToNarrationText(section?.heading || title, section?.moments ?? []),
    [section, title],
  );

  const narrationAllowed =
    variant === 'learner' &&
    narrationEnabled &&
    (checkpoint?.kind !== 'rate-your-gut' || gutChoice != null);
  useBlockNarration(narrationText, narrationAllowed);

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
  const sectionCounter =
    sections.length > 1
      ? `${sectionIndex + 1}/${sections.length} sections in this lesson`
      : null;

  const tutorResetKey = `${blockId ?? blockType}-${sectionIndex}`;

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      data-sandbox-tutor-shell
      data-tutor-module-id={moduleId || undefined}
      data-tutor-block-id={blockId || undefined}
      style={{ fontFamily: fontApp }}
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
          {sectionCounter ? (
            <p className="text-[13px] font-medium text-[color:var(--t2)]">{sectionCounter}</p>
          ) : null}
          <SandboxTopXpBadge xp={xp} />
        </div>
      </header>

      {/* BODY — left panel width grows; right column flex-shrinks (squeeze, not expand) */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className={cn(
            'h-full shrink-0 overflow-hidden',
            'transition-[width] duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)]',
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
              /* Always capped — when the left panel opens, this column gets narrower and content squeezes */
              'mx-auto w-full max-w-[880px] flex-1 bg-transparent',
              'px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12',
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
            <div className={cn('mb-8 space-y-4', styles.checkpointHost)}>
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
                <SandboxPointMomentBlock key={`m-${j}`} moment={m} />
              ))}
            </div>
          ) : null}

          {checkpoint?.kind === 'whats-next' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <WhatsNextCheckpoint
                items={checkpoint.items}
                label={checkpoint.label}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'spot-the-shift' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <SpotTheShiftCheckpoint
                quote={checkpoint.quote}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'fill-in-the-blank' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <FillInTheBlankCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'traffic-light' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <TrafficLightCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'predict-then-reveal' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <PredictThenRevealCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'rotary-dial' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <RotaryDialCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'connect-pairs' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <ConnectPairsCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'build-the-response' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <BuildTheResponseCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'spot-the-flaw' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <SpotTheFlawCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'circle-the-category' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <CircleTheCategoryCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}

          {checkpoint?.kind === 'rank-by-priority' && variant === 'learner' ? (
            <div className={cn('mt-10', styles.checkpointHost)}>
              <RankByPriorityCheckpoint
                config={checkpoint}
                onComplete={handleCheckpointComplete}
                variant={variant}
              />
            </div>
          ) : null}
          </article>
        </main>

        {!tutorOpen ? (
          <SandboxTutorAvatarButton
            onOpen={() => {
              setTutorMounted(true);
              setTutorOpen(true);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
