'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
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

function PointMomentBlock({ moment }: { moment: StandardReadMoment }) {
  const label = moment.label?.trim();
  return (
    <div className="space-y-2">
      {label ? (
        <p
          className="text-sm font-semibold text-[color:var(--blue)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, { style: { fontFamily: fontApp } })}
      {moment.caption ? (
        <p
          className="text-[13px] leading-relaxed text-[color:var(--t2)]"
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

/**
 * Objection Handling tutor-read shell — one section per screen, Continue paginates.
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

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    setSectionIndex(0);
    setGutChoice(null);
    awardedRef.current = false;
    completedRef.current = false;
  }, [blockId, blockType]);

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
  // Don't narrate tip body until gut is rated on rate-your-gut pages.
  const narrationAllowed =
    variant === 'learner' &&
    narrationEnabled &&
    (checkpoint?.kind !== 'rate-your-gut' || gutChoice != null);
  useBlockNarration(narrationText, narrationAllowed);

  // Unlock lesson Continue immediately — pagination is driven by ActionBar.
  // Rate-your-gut still gates advancing via advanceSection below.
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
    // Require rate-your-gut before leaving this section (Continue stays visible but no-ops).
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
            <p className="text-[11px] font-medium text-[color:var(--t2)]">{sectionCounter}</p>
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
