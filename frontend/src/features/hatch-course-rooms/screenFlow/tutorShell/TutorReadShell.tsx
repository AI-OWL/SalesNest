'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';
import { SectionTypePill, withFilledSectionLabels } from '../sectionTypeLabel';
import { SayThisNotThat } from '../components/SayThisNotThat';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { useTutorSessionXpStore } from './tutorSessionXp';
import { useAuthStore } from '@/store/authStore';
import { useBlockNarration } from './useBlockNarration';
import { resolveTutorReadSections } from './tutorReadSections';
import {
  CoachDock,
  CoachNarrationController,
  CoachTranscriptPanel,
  COACH_PANEL_PLACEHOLDER_CLASS,
  COACH_PANEL_RAIL_CLASS,
  COACH_PANEL_WIDTH,
  coachPanelRailStyle,
  expandSpokenBeatsWithBody,
  prefetchCoachBeat,
  speakCoachBeats,
  stopCoachSpeech,
  unlockCoachAudio,
  alignSpokenCloseToNext,
  warnOverlongCoachBeats,
  buildExamplePageSpokenBeats,
  useLessonCoachFrame,
  type TutorAvatarState,
} from './coach';
import { TUTOR_ASK_HINT, TUTOR_POST_EXPLAIN_INVITE } from './coach/tutorInvites';
import { lessonContentNeedsGeneration } from '@/features/hatch-course/lib/moduleContentComplete';
import { hatchGenerateLog, summarizeLessonContent } from '@/lib/hatch/hatchGenerateDebug';
import { PendingLessonGenerateCard } from '../PendingLessonGenerateCard';
import { parseReadLessonPartId } from '../expandReadLessons';
import {
  HowWouldYouSayCheckpoint,
  HOW_WOULD_YOU_SAY_MIN_LEN,
} from './checkpoints/HowWouldYouSayCheckpoint';
const fontApp = 'var(--font-app)';

/** Last in-block page, so Back can restore it after the shell remounts. */
const tutorReadPageMemory = new Map<string, number>();

function tutorReadPageKey(moduleId?: string, blockId?: string, blockType?: string) {
  return `${moduleId ?? ''}::${blockId ?? blockType ?? ''}`;
}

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
      continueLabel?: string;
      pageLabel?: string;
      continueDisabled?: boolean;
    } | null,
  ) => void;
  /** Course id for per-lesson regenerate when content is a placeholder. */
  courseId?: string | null;
  /** Refresh module after a single-lesson generate. */
  onLessonContentGenerated?: () => void | Promise<void>;
  /** Actual next flow screen type — used to keep close beats honest. */
  nextScreenType?: string | null;
  /** Restore the last paginated page when returning via Back. */
  resumeAtLastPage?: boolean;
}

function sectionGroundingText(section: {
  heading?: string;
  moments: StandardReadMoment[];
  goodBad?: { good?: string; bad?: string; goodWhy?: string; badWhy?: string };
}): string {
  const parts: string[] = [];
  if (section.heading?.trim()) parts.push(section.heading.trim());
  for (const m of section.moments) {
    const chunk = [m.label, m.text, m.caption]
      .map((x) => (x || '').trim())
      .filter(Boolean)
      .join('\n');
    if (chunk) parts.push(chunk);
  }
  if (section.goodBad?.good?.trim()) parts.push(`Say this: ${section.goodBad.good.trim()}`);
  if (section.goodBad?.bad?.trim()) parts.push(`Not this: ${section.goodBad.bad.trim()}`);
  return parts.join('\n\n');
}

/** Heading like "Lesson 1. Who We Are" — no page counter. */
function paginatedReadHeader(title: string): string {
  const clean = title.replace(/^#{1,2}\s+/, '').trim() || 'Read';
  const lessonSplit = clean.match(/^lesson\s+(\d+)\s*[.:—–\-|]?\s*(.*)$/i);
  if (lessonSplit) {
    const topic = (lessonSplit[2] || '').trim();
    return topic
      ? `Lesson ${lessonSplit[1]}. ${topic}`
      : `Lesson ${lessonSplit[1]}.`;
  }
  return clean;
}

function ReadBlockHeader({
  title,
  large,
}: {
  title: string;
  large?: boolean;
}) {
  const heading = paginatedReadHeader(title);
  return (
    <header className={large ? 'mb-11' : 'mb-8'}>
      <h1
        className={
          large
            ? 'text-[1.7rem] font-semibold leading-[1.22] tracking-[-0.022em] text-[color:var(--t1)] sm:text-[2rem]'
            : 'text-[1.55rem] font-semibold leading-[1.22] tracking-[-0.02em] text-[color:var(--t1)] sm:text-[1.8rem]'
        }
      >
        {renderInlineMarkup(heading)}
      </h1>
    </header>
  );
}

function momentsToNarrationText(
  heading: string | undefined,
  moments: StandardReadMoment[],
): string {
  const parts = heading ? [heading] : [];
  for (const m of moments) {
    if (m.label) parts.push(m.label);
    parts.push(m.text);
    // Captions on teaching points are often generator meta ("Focus on…");
    // only narrate why-notes on example lines.
    if (m.caption && m.kind !== 'point') parts.push(m.caption);
  }
  return parts.filter(Boolean).join('. ');
}

/** Break a wall-of-text CMS body into 2-sentence paragraphs for the reader. */
function readableTeachingText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  if (/\n\s*\n/.test(trimmed) || trimmed.split('\n').length > 3) return trimmed;
  if (trimmed.length < 280) return trimmed;
  const sentences = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length < 3) return trimmed;
  const paras: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    paras.push(sentences.slice(i, i + 2).join(' '));
  }
  return paras.join('\n\n');
}

function isArticleSubheadLabel(label: string): boolean {
  return /^(why this matters|the idea|key points|steal this|use this today|bottom line)$/i.test(
    label.trim(),
  );
}

function PointMomentBlock({
  moment,
  large,
  articleTitle,
}: {
  moment: StandardReadMoment;
  large?: boolean;
  articleTitle?: string;
}) {
  const label = moment.label?.trim();
  const hideLabel =
    !!label &&
    !!articleTitle?.trim() &&
    label.toLowerCase() === articleTitle.trim().toLowerCase();
  const caption = moment.caption?.trim();
  const showCaption =
    !!caption && !/^(key\s*point|note|tip|focus on)/i.test(caption);
  const articleSubhead = !!label && (large || isArticleSubheadLabel(label));

  return (
    <div className={cn(large ? 'space-y-3.5' : 'space-y-2')}>
      {label && !hideLabel ? (
        articleSubhead ? (
          <h2
            className="text-[1.05rem] font-semibold tracking-[-0.015em] text-[color:var(--t1)] sm:text-[1.125rem]"
            style={{ fontFamily: fontApp }}
          >
            {renderInlineMarkup(label)}
          </h2>
        ) : (
          <SectionTypePill label={label} />
        )
      ) : null}
      {renderStyledBlock(readableTeachingText(moment.text), {
        className: large
          ? 'text-[1.0625rem] leading-[1.8] text-[color:var(--t1)] sm:text-[1.125rem] sm:leading-[1.82]'
          : 'text-sn-base leading-[1.75] text-[color:var(--t1)]',
        style: { fontFamily: fontApp },
      })}
      {caption && showCaption ? (
        <p
          className="text-sn-base leading-relaxed text-[color:var(--t2)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(caption)}
        </p>
      ) : null}
    </div>
  );
}

function TutorSectionBody({
  section,
  large,
  articleTitle,
}: {
  section: {
    heading?: string;
    moments: StandardReadMoment[];
    goodBad?: {
      good: string;
      bad?: string;
      goodWhy?: string;
      badWhy?: string;
    };
  };
  large?: boolean;
  articleTitle?: string;
}) {
  const points = section.moments.filter((m) => m.kind === 'point');
  const avoids = section.moments.filter((m) => m.kind === 'avoid');
  const quotes = section.moments.filter((m) => m.kind === 'quote');
  const pageHeading = section.heading?.trim();
  // Blog layout: show page heading once as article subhead; don't stamp it onto every moment.
  const hasOwnLabels = points.some((p) => p.label?.trim());
  const labeledPoints = hasOwnLabels
    ? points
    : withFilledSectionLabels(points, pageHeading);
  const article = articleTitle?.trim();
  const showPageHeading =
    !!pageHeading &&
    pageHeading.toLowerCase() !== 'example' &&
    hasOwnLabels &&
    (!article || pageHeading.toLowerCase() !== article.toLowerCase());

  return (
    <div className={cn('space-y-8', large && 'space-y-10')}>
      {showPageHeading ? (
        <h2
          className="text-[1.15rem] font-semibold tracking-[-0.018em] text-[color:var(--t1)] sm:text-[1.25rem]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(pageHeading)}
        </h2>
      ) : null}
      {points.length ? (
        <div className={cn(large ? 'space-y-8' : 'space-y-6')}>
          {labeledPoints.map((m, j) => (
            <div key={`p-${j}`}>
              <PointMomentBlock moment={m} large={large} articleTitle={articleTitle} />
            </div>
          ))}
        </div>
      ) : null}

      {section.goodBad?.good || section.goodBad?.bad ? (
        <SayThisNotThat
          good={section.goodBad.good || ''}
          bad={section.goodBad.bad}
          goodCaption={section.goodBad.goodWhy}
          badCaption={section.goodBad.badWhy}
        />
      ) : null}

      {!section.goodBad?.good &&
        quotes.map((q, i) => (
          <SayThisNotThat
            key={`q-${i}`}
            good={q.text}
            bad={avoids[i]?.text}
            goodLabel={q.label || 'Say this'}
            badLabel={avoids[i]?.label || 'Not this'}
            goodCaption={q.caption}
            badCaption={avoids[i]?.caption}
          />
        ))}

      {!section.goodBad?.good &&
        avoids.slice(quotes.length).map((a, i) => (
          <SayThisNotThat
            key={`a-${i}`}
            good=""
            bad={a.text}
            badLabel={a.label || 'Not this'}
            badCaption={a.caption}
          />
        ))}
    </div>
  );
}

/**
 * Tutor-read shell — paginates packed teaching pages via Continue.
 * Coach speech and tutor chat are scoped to the current page.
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
  courseId,
  onLessonContentGenerated,
  nextScreenType = null,
  resumeAtLastPage = false,
}: TutorReadShellProps) {
  const { blockTitle: title, sections } = useMemo(
    () => resolveTutorReadSections(payload, rawContent, blockTitle),
    [payload, rawContent, blockTitle],
  );

  const pageMemoryKey = tutorReadPageKey(moduleId, blockId, blockType);
  const [sectionIndex, setSectionIndex] = useState(() => {
    const last = Math.max(0, sections.length - 1);
    if (!resumeAtLastPage) return 0;
    const saved = tutorReadPageMemory.get(pageMemoryKey);
    if (saved == null) return last;
    return Math.min(Math.max(0, saved), last);
  });
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorMounted, setTutorMounted] = useState(false);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const [speechError, setSpeechError] = useState<string | null>(null);
  /** Freeze dock pulse before this shell is unmounted by screen-flow AnimatePresence. */
  const [shellExiting, setShellExiting] = useState(false);
  const [avatarState, setAvatarState] = useState<TutorAvatarState>('idle');
  /** After a chat question, keep lesson TTS suspended until the panel resets. */
  const [chatOwnsVoice, setChatOwnsVoice] = useState(false);
  /** After explain finishes — invite the learner to ask the tutor. */
  const [offerChatInvite, setOfferChatInvite] = useState(false);
  const inviteSpokenRef = useRef(false);
  const chatOwnsVoiceRef = useRef(false);
  chatOwnsVoiceRef.current = chatOwnsVoice;
  const [howWouldYouSayDrafts, setHowWouldYouSayDrafts] = useState<
    Record<string, string>
  >({});

  const section =
    sections[Math.min(Math.max(sectionIndex, 0), Math.max(sections.length - 1, 0))];
  const sectionKey = section?.id ?? '';
  const howWouldYouSayDraft = howWouldYouSayDrafts[sectionKey] ?? '';
  const howWouldYouSayReady =
    variant === 'admin' ||
    !section?.howWouldYouSay ||
    howWouldYouSayDraft.trim().length >= HOW_WOULD_YOU_SAY_MIN_LEN;

  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const ensureModule = useTutorSessionXpStore((s) => s.ensureModule);
  const sessionXp = useTutorSessionXpStore((s) => s.xp);
  const prevXpRef = useRef(sessionXp);

  const completedRef = useRef(false);

  const spokenBeats = useMemo(() => {
    const page = section;
    if (page?.howWouldYouSay) {
      const nextType =
        sectionIndex < sections.length - 1 ? 'read' : nextScreenType;
      return alignSpokenCloseToNext(
        [
          'Quick checkpoint — put it in your own words first.',
          "Then we'll compare your line to Say this and Not this.",
        ],
        nextType,
      );
    }
    const stored = (page?.spokenBeats ?? [])
      .map((b) => b.trim())
      .filter(Boolean);
    const isExampleOnly =
      Boolean(page?.goodBad?.good || page?.goodBad?.bad) &&
      !(page?.moments ?? []).some((m) => m.kind === 'point' && m.text.trim());

    if (isExampleOnly && page) {
      const good = page.goodBad?.good?.trim() || '';
      const bad = page.goodBad?.bad?.trim() || '';
      const goodWhy =
        page.goodBad?.goodWhy?.trim() ||
        page.moments.find((m) => m.kind === 'quote')?.caption?.trim() ||
        '';
      const badWhy =
        page.goodBad?.badWhy?.trim() ||
        page.moments.find((m) => m.kind === 'avoid')?.caption?.trim() ||
        '';
      const built = buildExamplePageSpokenBeats({
        good,
        bad,
        goodWhy,
        badWhy,
        stored,
        side: good && bad ? 'pair' : bad && !good ? 'bad' : 'good',
      });
      const nextType =
        sectionIndex < sections.length - 1 ? 'read' : nextScreenType;
      return alignSpokenCloseToNext(built, nextType);
    }

    const bodyParts = (page?.moments ?? [])
      .map((m) =>
        [m.label, m.text, m.caption]
          .map((x) => (x || '').trim())
          .filter(Boolean)
          .join('. '),
      )
      .filter(Boolean);
    const bodyText = bodyParts.join(' ');
    const bookends =
      stored.length >= 1
        ? stored
        : [
            "Let's walk through this together.",
            'Focus on the key point here.',
          ];

    const expanded = expandSpokenBeatsWithBody(bookends, bodyText);
    const base = expanded.length >= 2 ? expanded : bookends.slice(0, 2);
    const nextType =
      sectionIndex < sections.length - 1 ? 'read' : nextScreenType;
    return alignSpokenCloseToNext(base, nextType);
  }, [section, sectionIndex, sections.length, nextScreenType]);

  // Learner always uses the coach mascot dock (voice still needs beats + narration on).
  const useCoachPlayer = variant === 'learner';

  useEffect(() => {
    console.log('[coach-tts]', 'read_shell.beats', {
      variant,
      blockId,
      storedBeatCount: sections.flatMap((s) => s.spokenBeats ?? []).length,
      spokenBeatCount: spokenBeats.length,
      useCoachPlayer,
      narrationEnabled,
      previews: spokenBeats.slice(0, 3).map((b) => b.replace(/\s+/g, ' ').trim().slice(0, 40)),
    });
    warnOverlongCoachBeats(
      spokenBeats,
      `read:${blockId || 'unknown'}`,
    );
  }, [
    variant,
    blockId,
    sections,
    spokenBeats,
    useCoachPlayer,
    narrationEnabled,
  ]);

  useEffect(() => {
    if (moduleId) ensureModule(moduleId);
  }, [moduleId, ensureModule]);

  useEffect(() => {
    completedRef.current = false;
    setHowWouldYouSayDrafts({});
    setTutorOpen(false);
    setTutorMounted(false);
    setChatOwnsVoice(false);
    setShellExiting(false);
    // Do NOT stopCoachSpeech here — parent effects run after the child
    // CoachNarrationController, so a mount-time stop kills speech that just started.
  }, [blockId, blockType]);

  useEffect(() => {
    const last = Math.max(0, sections.length - 1);
    if (resumeAtLastPage) {
      const saved = tutorReadPageMemory.get(pageMemoryKey);
      setSectionIndex(saved == null ? last : Math.min(Math.max(0, saved), last));
      return;
    }
    setSectionIndex(0);
    // resumeAtLastPage / pageMemoryKey captured from the block mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockId, blockType]);

  useEffect(() => {
    setSectionIndex((i) => Math.min(i, Math.max(sections.length - 1, 0)));
  }, [sections.length]);

  useEffect(() => {
    tutorReadPageMemory.set(pageMemoryKey, sectionIndex);
  }, [pageMemoryKey, sectionIndex]);

  // Keep chat mounted after first open so closing X does not wipe the conversation.
  useEffect(() => {
    if (tutorOpen) setTutorMounted(true);
  }, [tutorOpen]);

  const narrationText = useMemo(
    () =>
      section
        ? momentsToNarrationText(section.heading || title, section.moments ?? [])
        : '',
    [section, title],
  );

  const narrationAllowed = variant === 'learner' && narrationEnabled && !chatOwnsVoice;

  // Legacy pilot path (no spokenBeats): browser speechSynthesis.
  useBlockNarration(
    useCoachPlayer ? '' : narrationText,
    useCoachPlayer ? false : narrationAllowed,
  );

  const beatsKey = spokenBeats.join('\u0001');

  useLayoutEffect(() => {
    setSpeechError(null);
    setOfferChatInvite(false);
    inviteSpokenRef.current = false;
    if (!useCoachPlayer) {
      setActiveBeatIndex(-1);
      setVisibleCount(0);
      return;
    }
    if (!narrationAllowed) {
      setActiveBeatIndex(0);
      setVisibleCount(spokenBeats.length ? 1 : 0);
      return;
    }
    setActiveBeatIndex(-1);
    setVisibleCount(0);
    // Prefetch ASAP — do not stop speech here; CoachNarrationController owns the chain.
    if (narrationAllowed && spokenBeats[0]) {
      prefetchCoachBeat(spokenBeats[0]);
      if (spokenBeats[1]) prefetchCoachBeat(spokenBeats[1]);
    }
  }, [beatsKey, useCoachPlayer, narrationAllowed, spokenBeats]);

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

  // Silent mode: when all bubbles have shown, invite questions.
  useEffect(() => {
    if (!useCoachPlayer || narrationAllowed) return;
    if (spokenBeats.length < 1) return;
    if (visibleCount < spokenBeats.length) return;
    setOfferChatInvite(true);
  }, [useCoachPlayer, narrationAllowed, visibleCount, spokenBeats.length]);

  const handleSpeakingProgress = useCallback((index: number) => {
    setActiveBeatIndex(index);
    setVisibleCount(index + 1);
  }, []);

  const handleNarrationComplete = useCallback(() => {
    if (chatOwnsVoiceRef.current) return;
    setOfferChatInvite(true);
    if (!narrationAllowed || inviteSpokenRef.current) return;
    inviteSpokenRef.current = true;
    // Short spoken invite so learners know they can talk to the mascot.
    window.setTimeout(() => {
      if (chatOwnsVoiceRef.current) return;
      speakCoachBeats([TUTOR_POST_EXPLAIN_INVITE], {
        onStart: () =>
          setAvatarState((s) =>
            s === 'wrong' || s === 'correct' ? s : 'talking',
          ),
        onBeatEnd: () =>
          setAvatarState((s) =>
            s === 'correct' || s === 'wrong' ? s : 'idle',
          ),
        onDone: () =>
          setAvatarState((s) =>
            s === 'correct' || s === 'wrong' ? s : 'idle',
          ),
      });
    }, 420);
  }, [narrationAllowed]);

  // XP gain / checkpoint success while this shell is mounted → correct reaction.
  useEffect(() => {
    if (sessionXp > prevXpRef.current) {
      setAvatarState('correct');
    }
    prevXpRef.current = sessionXp;
  }, [sessionXp]);

  useEffect(() => {
    if (shellExiting) setAvatarState('idle');
  }, [shellExiting]);

  useEffect(() => {
    if (variant === 'admin') {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    // Unlock Continue — real checkpoints are separate flow screens, not inline.
    onComplete();
  }, [variant, onComplete, blockId]);

  const advanceSection = useCallback((): 'consumed' | 'done' => {
    unlockCoachAudio();
    stopCoachSpeech();
    if (
      variant === 'learner' &&
      section?.howWouldYouSay &&
      howWouldYouSayDraft.trim().length < HOW_WOULD_YOU_SAY_MIN_LEN
    ) {
      return 'consumed';
    }
    if (sectionIndex < sections.length - 1) {
      setSectionIndex((i) => i + 1);
      setOfferChatInvite(false);
      inviteSpokenRef.current = false;
      return 'consumed';
    }
    setShellExiting(true);
    return 'done';
  }, [
    sectionIndex,
    sections.length,
    variant,
    section?.howWouldYouSay,
    howWouldYouSayDraft,
  ]);

  const retreatSection = useCallback((): 'consumed' | 'done' => {
    if (sectionIndex > 0) {
      stopCoachSpeech();
      setSectionIndex((i) => i - 1);
      setOfferChatInvite(false);
      inviteSpokenRef.current = false;
      return 'consumed';
    }
    return 'done';
  }, [sectionIndex]);

  useEffect(() => {
    if (!onRegisterTutorNav) return;
    onRegisterTutorNav({
      onContinue: advanceSection,
      onBack: retreatSection,
      continueLabel: section?.howWouldYouSay
        ? howWouldYouSayReady
          ? 'See Say this / Not this'
          : undefined
        : sectionIndex < sections.length - 1
          ? 'Continue'
          : undefined,
      continueDisabled:
        variant === 'learner' &&
        Boolean(section?.howWouldYouSay) &&
        !howWouldYouSayReady,
      pageLabel:
        sections.length > 1 ? `${sectionIndex + 1}/${sections.length}` : undefined,
    });
    return () => onRegisterTutorNav(null);
  }, [
    onRegisterTutorNav,
    advanceSection,
    retreatSection,
    sectionIndex,
    sections.length,
    section?.howWouldYouSay,
    howWouldYouSayReady,
    variant,
  ]);

  const displayHeading = title;
  const tutorResetKey = `${blockId ?? blockType}-${sectionIndex}`;
  const screenText = section ? sectionGroundingText(section) : '';

  const needsGeneration = useMemo(() => {
    if (lessonContentNeedsGeneration(rawContent)) return true;
    const texts = sections.flatMap((s) => (s.moments ?? []).map((m) => m.text || ''));
    const hasPair = sections.some((s) => s.goodBad?.good || s.goodBad?.bad);
    if (!texts.length && !hasPair) return true;
    return texts.some((t) => /is being prepared/i.test(t));
  }, [rawContent, sections]);

  useEffect(() => {
    const populated = !lessonContentNeedsGeneration(rawContent);
    const texts = sections.flatMap((s) => (s.moments ?? []).map((m) => m.text || ''));
    console.log('[hatch-generate] 🎨 TutorReadShell render', {
      variant,
      blockType,
      blockId,
      courseId: courseId ?? null,
      moduleId: moduleId ?? null,
      sectionCount: sections.length,
      momentTextCount: texts.filter(Boolean).length,
      momentPreviews: texts.map((t) => t.slice(0, 50)),
      needsGeneration,
      contentPopulated: populated,
      rawKeys: rawContent ? Object.keys(rawContent) : [],
      columnCount: Array.isArray(rawContent?.columns) ? rawContent.columns.length : 0,
      firstColumnKeys:
        Array.isArray(rawContent?.columns) &&
        rawContent.columns[0] &&
        typeof rawContent.columns[0] === 'object'
          ? Object.keys(rawContent.columns[0] as object)
          : [],
      showingGenerateCard: needsGeneration,
    });
    hatchGenerateLog('tutor-read render', {
      variant,
      blockType,
      blockId,
      courseId: courseId ?? null,
      moduleId: moduleId ?? null,
      sectionCount: sections.length,
      momentTexts: texts.map((t) => t.slice(0, 40)),
      needsGeneration,
      canGenerateUi: Boolean(courseId && moduleId && blockId),
      content: summarizeLessonContent(rawContent),
      columnCount: Array.isArray(rawContent?.columns) ? rawContent.columns.length : 0,
      firstColumnKeys:
        Array.isArray(rawContent?.columns) &&
        rawContent.columns[0] &&
        typeof rawContent.columns[0] === 'object'
          ? Object.keys(rawContent.columns[0] as object)
          : [],
    });
  }, [blockId, blockType, courseId, moduleId, needsGeneration, rawContent, sections, variant]);

  const generateBlockId = useMemo(() => {
    if (!blockId) return null;
    return parseReadLessonPartId(blockId)?.parentId ?? blockId;
  }, [blockId]);

  const canManageLessons = useAuthStore((s) => s.role !== 'salesrep');
  const showInShellPageNav = !onRegisterTutorNav && sections.length > 1;

  const pageNav = showInShellPageNav ? (
    <div
      data-tutor-page-nav
      className="mt-10 flex items-center justify-between gap-3"
    >
      <button
        type="button"
        disabled={sectionIndex <= 0}
        onClick={() => retreatSection()}
        className="h-10 rounded-xl px-3 text-sn-sm font-medium text-[color:var(--t2)] disabled:opacity-30"
      >
        Back
      </button>
      <span className="text-sn-xs tabular-nums text-[color:var(--t3)]">
        {sectionIndex + 1} / {sections.length}
      </span>
      <button
        type="button"
        onClick={() => {
          const result = advanceSection();
          if (result === 'done') onComplete();
        }}
        className="h-10 rounded-xl bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white"
      >
        Continue
      </button>
    </div>
  ) : null;

  const handleAvatarStateChange = useCallback((s: TutorAvatarState) => {
    setAvatarState((prev) =>
      s === 'talking'
        ? 'talking'
        : s === 'reading'
          ? 'reading'
          : prev === 'correct' || prev === 'wrong'
            ? prev
            : 'idle',
    );
  }, []);

  const handleCelebrateComplete = useCallback(() => {
    setAvatarState('idle');
  }, []);

  const lessonCoach = useLessonCoachFrame();
  const useSharedCoachFrame = Boolean(lessonCoach && variant === 'learner');

  // Sync voice/avatar into the persistent lesson coach panel when present.
  useEffect(() => {
    if (!useSharedCoachFrame || !lessonCoach || !useCoachPlayer) return;
    lessonCoach.syncCoach({
      resetKey: tutorResetKey,
      moduleId,
      blockId: generateBlockId ?? blockId,
      sectionHeading: section?.heading || displayHeading,
      screenText,
      voiceBeats: spokenBeats,
      activeBeatIndex,
      avatarState,
      speechError,
      offerChatInvite,
      onCelebrateComplete: handleCelebrateComplete,
      onAvatarStateChange: handleAvatarStateChange,
      onChatVoiceActive: setChatOwnsVoice,
      readingWhileWaiting: false,
    });
  }, [
    useSharedCoachFrame,
    lessonCoach,
    useCoachPlayer,
    tutorResetKey,
    moduleId,
    generateBlockId,
    blockId,
    section?.heading,
    displayHeading,
    screenText,
    offerChatInvite,
    spokenBeats,
    activeBeatIndex,
    avatarState,
    speechError,
    handleCelebrateComplete,
    handleAvatarStateChange,
  ]);

  // Keep local open state mirrored when the shared frame owns the panel.
  useEffect(() => {
    if (!useSharedCoachFrame || !lessonCoach) return;
    setTutorOpen(lessonCoach.tutorOpen);
  }, [useSharedCoachFrame, lessonCoach, lessonCoach?.tutorOpen]);

  // ── Coach player path (sandbox-matched layout) ──────────────────────────
  if (useCoachPlayer) {
    const article = (
      <article
        className={cn(
          'mx-auto w-full max-w-[var(--lesson-content-max,640px)] flex-1 bg-transparent',
          'px-6 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24',
          /* Clear fixed coach dock + ActionBar */
          'pb-[calc(4.75rem+8.5rem+env(safe-area-inset-bottom,0px))]',
        )}
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={tutorResetKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            <ReadBlockHeader
              title={displayHeading}
              large
            />

            <div className="space-y-12">
              {section ? (
                <section key={section.id}>
                  {section.howWouldYouSay ? (
                    <HowWouldYouSayCheckpoint
                      config={section.howWouldYouSay}
                      value={howWouldYouSayDraft}
                      onChange={(value) =>
                        setHowWouldYouSayDrafts((prev) => ({
                          ...prev,
                          [sectionKey]: value,
                        }))
                      }
                      variant={variant}
                    />
                  ) : (
                    <TutorSectionBody section={section} large articleTitle={displayHeading} />
                  )}
                </section>
              ) : null}
            </div>

            {needsGeneration ? (
              <PendingLessonGenerateCard
                courseId={courseId}
                moduleId={moduleId}
                blockId={generateBlockId}
                title={displayHeading}
                onGenerated={onLessonContentGenerated}
                showGenerateButton={canManageLessons}
              />
            ) : null}

            {pageNav}

            <div className="min-h-[4rem]" aria-hidden />
          </motion.div>
        </AnimatePresence>
      </article>
    );

    const narration = (
      <CoachNarrationController
        beats={spokenBeats}
        narrationOn={narrationAllowed && !chatOwnsVoice}
        onSpeakingProgress={handleSpeakingProgress}
        onError={setSpeechError}
        onNarrationStart={() =>
          setAvatarState((s) =>
            s === 'wrong' || s === 'correct' ? s : 'talking',
          )
        }
        onBeatGap={() =>
          setAvatarState((s) =>
            s === 'correct' || s === 'wrong' ? s : 'idle',
          )
        }
        onNarrationEnd={() =>
          setAvatarState((s) =>
            s === 'correct' || s === 'wrong' ? s : 'idle',
          )
        }
        onNarrationComplete={handleNarrationComplete}
      />
    );

    // Shared lesson frame owns panel + centering — only render the article.
    if (useSharedCoachFrame) {
      return (
        <div
          className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden"
          data-tutor-coach-shell
          data-tutor-module-id={moduleId || undefined}
          data-tutor-block-id={blockId || undefined}
          style={{ fontFamily: fontApp }}
          onPointerDownCapture={unlockCoachAudio}
          onKeyDownCapture={unlockCoachAudio}
        >
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
            {article}
          </main>
          {narration}
        </div>
      );
    }

    return (
      <div
        className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden"
        data-tutor-coach-shell
        data-tutor-module-id={moduleId || undefined}
        data-tutor-block-id={blockId || undefined}
        style={{ fontFamily: fontApp }}
        onPointerDownCapture={unlockCoachAudio}
        onKeyDownCapture={unlockCoachAudio}
      >
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <main
            className={cn(
              'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto',
              'transition-[padding] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;',
            )}
            style={{ paddingLeft: tutorOpen ? COACH_PANEL_WIDTH : 0 }}
          >
            {article}
          </main>

          <div
            className={COACH_PANEL_PLACEHOLDER_CLASS}
            style={{ width: tutorOpen ? COACH_PANEL_WIDTH : 0 }}
            aria-hidden
          />
          <div
            className={cn(
              COACH_PANEL_RAIL_CLASS,
              tutorOpen
                ? 'border-[color:var(--line2)]'
                : 'border-transparent pointer-events-none',
            )}
            style={coachPanelRailStyle(tutorOpen)}
            aria-hidden={!tutorOpen}
          >
            {tutorMounted ? (
              <div className="h-full min-h-0" style={{ width: COACH_PANEL_WIDTH }}>
                <CoachTranscriptPanel
                  resetKey={tutorResetKey}
                  moduleId={moduleId}
                  blockId={generateBlockId ?? blockId}
                  sectionHeading={section?.heading || displayHeading}
                  screenText={screenText}
                  open={tutorOpen}
                  onClose={() => setTutorOpen(false)}
                  voiceBeats={spokenBeats}
                  activeBeatIndex={activeBeatIndex}
                  avatarState={avatarState}
                  onCelebrateComplete={handleCelebrateComplete}
                  onAvatarStateChange={handleAvatarStateChange}
                  onChatVoiceActive={setChatOwnsVoice}
                />
              </div>
            ) : null}
          </div>

          {narration}

          {!tutorOpen && narrationEnabled ? (
            <CoachDock
              beats={offerChatInvite ? [] : spokenBeats}
              activeBeatIndex={offerChatInvite ? 0 : activeBeatIndex}
              previewText={offerChatInvite ? TUTOR_POST_EXPLAIN_INVITE : null}
              askHint={TUTOR_ASK_HINT}
              speechError={speechError}
              pulse={!shellExiting}
              avatarState={avatarState}
              onCelebrateComplete={() => setAvatarState('idle')}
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
  // Reached only when useCoachPlayer is false (admin / non-coach path).
  return (
    <div
      data-tutor-module-id={moduleId || undefined}
      data-tutor-block-id={blockId || undefined}
      className="flex w-full shrink-0 flex-col items-center px-6 pb-6 pt-16 sm:pt-20"
      style={{ fontFamily: fontApp }}
    >
      <article className="w-full max-w-2xl px-1 py-2 sm:px-2">
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={tutorResetKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            <ReadBlockHeader
              title={displayHeading}
            />

            <div className="space-y-10">
              {section ? (
                <section key={section.id}>
                  {section.howWouldYouSay ? (
                    <HowWouldYouSayCheckpoint
                      config={section.howWouldYouSay}
                      value={howWouldYouSayDraft}
                      onChange={(value) =>
                        setHowWouldYouSayDrafts((prev) => ({
                          ...prev,
                          [sectionKey]: value,
                        }))
                      }
                      variant={variant}
                    />
                  ) : (
                    <TutorSectionBody section={section} articleTitle={displayHeading} />
                  )}
                </section>
              ) : null}
            </div>

            {needsGeneration ? (
              <PendingLessonGenerateCard
                courseId={courseId}
                moduleId={moduleId}
                blockId={generateBlockId}
                title={displayHeading}
                onGenerated={onLessonContentGenerated}
                showGenerateButton={canManageLessons}
              />
            ) : null}

            {pageNav}
          </motion.div>
        </AnimatePresence>
      </article>
    </div>
  );
}
