'use client';

/**
 * Teacher intro after module overview.
 * First course module: mascot greets. Later modules: short “now we will learn …” handoff.
 */

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import type { TutorWelcomeScreen } from '../screenFlowTypes';
import {
  CoachNarrationController,
  TutorAvatar,
  unlockCoachAudio,
  type TutorAvatarState,
} from '../tutorShell/coach';

const fontApp = 'var(--font-app)';
const easeSmooth = [0.34, 1.1, 0.64, 1] as const;

export interface TutorWelcomeProps {
  screen: TutorWelcomeScreen;
  onComplete: () => void;
}

function buildWelcomeBeats(moduleTitle: string, isFirstModule: boolean): string[] {
  const title = moduleTitle.trim() || 'this module';
  if (isFirstModule) {
    return [
      'Hey! Nice to meet you. I am your coach.',
      `Today we will dive into ${title}.`,
      'Stuck on something? Just tap me and ask.',
    ];
  }
  return [`Now we will learn ${title}.`];
}

export function TutorWelcome({ screen, onComplete }: TutorWelcomeProps) {
  const moduleTitle = screen.payload.moduleTitle?.trim() || 'this module';
  const isFirstModule = Boolean(screen.payload.isFirstModule);
  const beats = useMemo(
    () => buildWelcomeBeats(moduleTitle, isFirstModule),
    [moduleTitle, isFirstModule],
  );
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const [avatarState, setAvatarState] = useState<TutorAvatarState>('idle');
  const [activeBeat, setActiveBeat] = useState(0);
  const [readyToContinue, setReadyToContinue] = useState(false);
  const [needsTapToHear, setNeedsTapToHear] = useState(false);
  const [narrationOn, setNarrationOn] = useState(true);

  // Entering from the intro CTA is a user gesture; unlock so TTS can play.
  useEffect(() => {
    unlockCoachAudio();
  }, []);

  // If narration is off, do not wait on voice before allowing continue.
  useEffect(() => {
    if (!narrationEnabled) setReadyToContinue(true);
  }, [narrationEnabled]);

  const bubble = beats[Math.min(activeBeat, beats.length - 1)] ?? beats[0];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
      style={{ fontFamily: fontApp }}
      data-tutor-welcome
      onPointerDownCapture={unlockCoachAudio}
    >
      <CoachNarrationController
        beats={beats}
        narrationOn={narrationOn && narrationEnabled}
        onSpeakingProgress={(index) => setActiveBeat(index)}
        onNarrationStart={() => {
          setNeedsTapToHear(false);
          setAvatarState('talking');
        }}
        onBeatGap={() => setAvatarState('reading')}
        onNarrationEnd={() => setAvatarState('reading')}
        onNarrationComplete={() => {
          setAvatarState('idle');
          setActiveBeat(beats.length - 1);
          setReadyToContinue(true);
        }}
        onError={(message) => {
          if (!message) return;
          if (/not allowed|play\(\)|blocked/i.test(message)) {
            setNeedsTapToHear(true);
            setReadyToContinue(true);
            return;
          }
          // Still let them continue if TTS fails for another reason.
          setReadyToContinue(true);
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `
            radial-gradient(ellipse 70% 45% at 50% 85%, color-mix(in oklab, var(--blue) 18%, transparent) 0%, transparent 55%),
            radial-gradient(ellipse 50% 35% at 50% 10%, color-mix(in oklab, var(--blue) 8%, transparent) 0%, transparent 50%),
            var(--bg)
          `,
        }}
      />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: easeSmooth }}
          className="mb-5 flex max-w-[22rem] flex-col items-center"
        >
          <motion.div
            key={bubble}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className={cn(
              'relative mb-4 w-max max-w-full rounded-lg',
              'border border-[color:var(--line2)] bg-[color:var(--s2)]',
              'px-4 py-3 text-left text-[15px] font-medium leading-[1.45] text-[color:var(--t1)]',
              'shadow-[0_10px_28px_hsl(var(--foreground)/0.08)]',
            )}
            role="status"
            aria-live="polite"
          >
            {bubble}
            <span
              aria-hidden
              className="absolute -bottom-1.5 left-8 h-3 w-3 rotate-45 border-b border-r border-[color:var(--line2)] bg-[color:var(--s2)]"
            />
          </motion.div>

          <TutorAvatar
            state={avatarState}
            size="lg"
            className="mx-auto"
            aria-label="Your coach"
            title="Your coach"
            onClick={() => {
              unlockCoachAudio();
              if (needsTapToHear || !readyToContinue) {
                setNeedsTapToHear(false);
                setNarrationOn(false);
                window.setTimeout(() => setNarrationOn(true), 0);
              }
            }}
          />
        </motion.div>

        {isFirstModule ? (
          <>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--t3)]"
            >
              Your coach
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.22 }}
              className="max-w-md text-[1.65rem] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]"
            >
              Let&apos;s dig into {moduleTitle}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.3 }}
              className="mt-3 max-w-sm text-[15px] leading-relaxed text-[color:var(--t2)]"
            >
              {needsTapToHear
                ? 'Tap me if you want to hear the intro, or hit start whenever you are ready.'
                : 'I am right here with you. If anything feels unclear, just tap me and ask.'}
            </motion.p>
          </>
        ) : (
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.22 }}
            className="max-w-md text-[1.65rem] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.85rem]"
          >
            Now we will learn {moduleTitle}
          </motion.h1>
        )}

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: readyToContinue || needsTapToHear ? 1 : 0.55, y: 0 }}
          transition={{ duration: 0.35, delay: 0.35 }}
          disabled={!readyToContinue && !needsTapToHear}
          onClick={() => {
            unlockCoachAudio();
            onComplete();
          }}
          className={cn(
            'mt-8 rounded-full px-8 py-3 text-sm font-semibold transition-colors',
            'bg-[color:var(--blue)] text-white',
            'hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60',
          )}
        >
          {readyToContinue || needsTapToHear
            ? isFirstModule
              ? 'Start learning'
              : 'Continue'
            : 'Just a moment'}
        </motion.button>
      </div>
    </motion.div>
  );
}
