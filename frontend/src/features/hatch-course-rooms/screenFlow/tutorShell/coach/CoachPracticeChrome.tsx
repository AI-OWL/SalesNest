'use client';

/**
 * Shared coach chrome for checkpoints, quiz, and activities:
 * - frames the task with voice when narration is on
 * - on wrong/correct:
 *     reaction anim + short line ("Not quite." / "Nice catch.")
 *     → pause → talking guidance
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore';
import { cn } from '@/lib/utils';
import { CoachDock } from './CoachDock';
import { CoachNarrationController } from './CoachNarrationController';
import {
  CoachTranscriptPanel,
  COACH_CONTENT_MAX,
  COACH_CONTENT_MAX_OPEN,
  COACH_CONTENT_MIRROR_PAD,
  COACH_PANEL_PLACEHOLDER_CLASS,
  COACH_PANEL_RAIL_CLASS,
  COACH_PANEL_WIDTH,
  coachPanelRailStyle,
} from './CoachTranscriptPanel';
import { useLessonCoachFrame } from './LessonCoachFrame';
import type { TutorAvatarState } from './TutorAvatar';
import {
  unlockCoachAudio,
  stopCoachSpeech,
  prefetchCoachBeat,
  speakCoachBeats,
} from './speakBeats';
import { resolvePracticeCoachBeats } from './practiceCoachBeats';
import { buildOutcomeBeatScript, type CoachBeatCue } from './coachBeatScript';
import { reactToPractice } from '@/features/hatch-learning/api';

export type PracticeCoachStatus = 'idle' | 'wrong' | 'correct' | 'done';

/** Fallback if TutorAvatar never reports reaction complete. */
const REACTION_FALLBACK_MS = 1800;
/** Let the Rive nod/shake play before any TTS remount/work. */
const REACTION_ANIM_ONLY_MS = 900;

function sleep(ms: number, signal: { cancelled: boolean }) {
  return new Promise<void>((resolve) => {
    if (ms <= 0 || signal.cancelled) {
      resolve();
      return;
    }
    window.setTimeout(() => resolve(), ms);
  });
}

function compactScreenPayload(payload: Record<string, unknown> | null | undefined) {
  if (!payload) return {};
  const keep: Record<string, unknown> = {};
  for (const key of [
    'question',
    'prompt',
    'title',
    'instruction',
    'options',
    'items',
    'cards',
    'lines',
    'sentence',
  ]) {
    const v = payload[key];
    if (v != null && v !== '') keep[key] = v;
  }
  return keep;
}

export function CoachPracticeChrome({
  children,
  variant = 'learner',
  moduleId,
  blockId,
  blockType,
  payload,
  title,
  instruction,
  status = 'idle',
  /** Bumped on every answer so repeat wrongs re-fire Rive triggers. */
  reactionKey = 0,
  /** What the rep just chose / built — used for live coach copy. */
  choice = '',
}: {
  children: ReactNode;
  variant?: 'learner' | 'admin';
  moduleId?: string;
  blockId?: string;
  blockType?: string;
  payload?: Record<string, unknown> | null;
  title?: string;
  instruction?: string;
  status?: PracticeCoachStatus;
  reactionKey?: number;
  choice?: string;
}) {
  const narrationEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const isAssessment =
    blockType === 'module_assessment' || blockType === 'module_assessment_report';
  const showTutor = variant === 'learner' && !isAssessment && narrationEnabled;
  const voiceOn = showTutor && narrationEnabled;

  const resolved = useMemo(
    () =>
      resolvePracticeCoachBeats({
        blockType,
        payload,
        title,
        instruction,
      }),
    [blockType, payload, title, instruction],
  );

  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorMounted, setTutorMounted] = useState(false);
  const [voiceBeats, setVoiceBeats] = useState(resolved.framing);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [avatarState, setAvatarState] = useState<TutorAvatarState>('idle');
  const [avatarReactionKey, setAvatarReactionKey] = useState(0);
  /** When true, bubble text is shown but CoachNarrationController stays unmounted. */
  const [directSpeech, setDirectSpeech] = useState(false);
  /** After a chat question, keep practice TTS suspended until the panel resets. */
  const [chatOwnsVoice, setChatOwnsVoice] = useState(false);
  const lessonCoach = useLessonCoachFrame();
  const useSharedCoachFrame = Boolean(lessonCoach && showTutor);
  const dockVisible = useSharedCoachFrame
    ? !lessonCoach!.tutorOpen
    : !tutorOpen;
  const dockVisibleRef = useRef(dockVisible);
  dockVisibleRef.current = dockVisible;
  const tutorResetKey = `${blockId || 'practice'}:${blockType || 'task'}`;
  const practiceVoiceOn = voiceOn && !chatOwnsVoice;
  const lastStatusRef = useRef<PracticeCoachStatus>('idle');
  const lastReactionKeyRef = useRef(0);
  const speakingRef = useRef(false);
  const reactingRef = useRef(false);
  const scriptGenRef = useRef(0);
  const fetchGenRef = useRef(0);
  const reactionAnimWaiterRef = useRef<(() => void) | null>(null);
  const talkWaiterRef = useRef<(() => void) | null>(null);
  const lastStartedOutcomeRef = useRef<PracticeCoachStatus | null>(null);
  const lastStartedAtRef = useRef(0);
  const wrongAttemptRef = useRef(0);
  const choiceRef = useRef(choice);
  choiceRef.current = choice;
  const framingKey = resolved.framing.join('\u0001');
  const onWrongKey = resolved.onWrong.join('\u0001');
  const onCorrectKey = resolved.onCorrect.join('\u0001');

  const cancelScript = () => {
    scriptGenRef.current += 1;
    reactionAnimWaiterRef.current?.();
    reactionAnimWaiterRef.current = null;
    talkWaiterRef.current?.();
    talkWaiterRef.current = null;
  };

  /** Rive clip finished — do not flip to talking while still in reaction phase. */
  const finishAvatarReaction = useCallback(() => {
    const waiter = reactionAnimWaiterRef.current;
    reactionAnimWaiterRef.current = null;
    waiter?.();
  }, []);

  const fireAvatar = (next: 'correct' | 'wrong') => {
    reactingRef.current = true;
    speakingRef.current = false;
    // Stop framing TTS so isTalking cannot block the Rive trigger.
    stopCoachSpeech();
    // Keep narration controller unmounted during the reaction window.
    setDirectSpeech(true);
    setVoiceBeats([]);
    setActiveBeatIndex(0);
    setAvatarState(next);
    setAvatarReactionKey((k) => k + 1);
  };

  const waitForReactionAnim = (signal: { cancelled: boolean }) =>
    new Promise<void>((resolve) => {
      if (signal.cancelled) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        reactionAnimWaiterRef.current = null;
        resolve();
      };
      reactionAnimWaiterRef.current = done;
      window.setTimeout(done, REACTION_FALLBACK_MS);
    });

  const waitForTalkDone = (signal: { cancelled: boolean }) =>
    new Promise<void>((resolve) => {
      if (signal.cancelled) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        talkWaiterRef.current = null;
        resolve();
      };
      talkWaiterRef.current = done;
    });

  /** Speak via controller (framing / guidance) — mounts CoachNarrationController. */
  const speakViaController = async (
    lines: string[],
    signal: { cancelled: boolean },
  ) => {
    if (lines.length < 1 || signal.cancelled) return;
    setDirectSpeech(false);
    if (!voiceOn) {
      setVoiceBeats(lines);
      setActiveBeatIndex(0);
      return;
    }
    unlockCoachAudio();
    if (lines[0]) prefetchCoachBeat(lines[0]);
    if (lines[1]) prefetchCoachBeat(lines[1]);
    setVoiceBeats(lines);
    setActiveBeatIndex(-1);
    await waitForTalkDone(signal);
  };

  /**
   * Speak one reaction line without mounting CoachNarrationController
   * (avoids stop/prefetch thrash that was canceling the Rive nod).
   */
  const speakReactionLineDirect = (
    line: string,
    signal: { cancelled: boolean },
  ) =>
    new Promise<void>((resolve) => {
      if (signal.cancelled || !line) {
        resolve();
        return;
      }
      setVoiceBeats([line]);
      setActiveBeatIndex(0);
      if (!voiceOn) {
        resolve();
        return;
      }
      unlockCoachAudio();
      speakingRef.current = true;
      const ok = speakCoachBeats([line], {
        onStart: () => {
          speakingRef.current = true;
        },
        onDone: () => {
          speakingRef.current = false;
          resolve();
        },
        onError: () => {
          speakingRef.current = false;
          resolve();
        },
      });
      if (!ok) {
        speakingRef.current = false;
        resolve();
      }
    });

  const fetchLiveOutcomeScript = async (
    outcome: 'wrong' | 'correct',
    fetchGen: number,
  ): Promise<CoachBeatCue[] | null> => {
    const stored =
      outcome === 'wrong' ? resolved.onWrongScript : resolved.onCorrectScript;
    if (!moduleId) {
      if (fetchGen !== fetchGenRef.current) return null;
      return stored;
    }
    const attempt =
      outcome === 'wrong' ? Math.max(1, wrongAttemptRef.current) : 1;
    try {
      const { data, error } = await reactToPractice(moduleId, {
        outcome,
        attempt,
        blockId,
        blockType,
        title,
        instruction,
        choice: choiceRef.current,
        screenPayload: compactScreenPayload(payload),
      });
      if (fetchGen !== fetchGenRef.current) return null;
      if (error || !data?.reaction?.trim() || !data?.guide?.trim()) return stored;
      return buildOutcomeBeatScript(outcome, [data.reaction.trim(), data.guide.trim()]);
    } catch {
      if (fetchGen !== fetchGenRef.current) return null;
      return stored;
    }
  };

  /** Dock: reading while copy generates. Then nod/shake + speech. */
  const runLiveOutcome = async (
    outcome: 'wrong' | 'correct',
    fetchGen: number,
  ) => {
    const gen = ++scriptGenRef.current;
    const signal = {
      get cancelled() {
        return gen !== scriptGenRef.current;
      },
    };

    const useReadingPose = dockVisibleRef.current;
    const fetchP = fetchLiveOutcomeScript(outcome, fetchGen).then((script) => {
      if (fetchGen !== fetchGenRef.current || signal.cancelled || !script) {
        return null;
      }
      const reaction = script.find((c) => c.kind === 'reaction');
      const line =
        reaction && reaction.kind === 'reaction' ? reaction.line?.trim() : '';
      if (line) {
        setVoiceBeats([line]);
        setActiveBeatIndex(0);
        if (voiceOn) prefetchCoachBeat(line);
      }
      return script;
    });

    if (useReadingPose) {
      reactingRef.current = false;
      speakingRef.current = false;
      stopCoachSpeech();
      setDirectSpeech(true);
      setAvatarState('reading');
    }
    fireAvatar(outcome);

    await Promise.all([
      fetchP,
      waitForReactionAnim(signal),
      sleep(REACTION_ANIM_ONLY_MS, signal),
    ]);
    if (fetchGen !== fetchGenRef.current || signal.cancelled) return;
    const script = await fetchP;
    if (!script) return;
    await speakFetchedOutcome(script, signal);
  };

  const speakFetchedOutcome = async (
    script: CoachBeatCue[],
    signal: { cancelled: boolean },
  ) => {
    const reaction = script.find((c) => c.kind === 'reaction');
    const line =
      reaction && reaction.kind === 'reaction' ? reaction.line?.trim() : '';
    const talks: string[] = [];
    let pauseMs = 0;
    for (const cue of script) {
      if (cue.kind === 'pause') pauseMs = cue.ms;
      if (cue.kind === 'talk') talks.push(cue.text);
    }

    if (line) {
      await speakReactionLineDirect(line, signal);
    }
    if (signal.cancelled) return;

    reactingRef.current = false;
    speakingRef.current = false;
    stopCoachSpeech();
    setDirectSpeech(false);
    setVoiceBeats([]);
    setActiveBeatIndex(0);
    setAvatarState('reading');

    if (pauseMs > 0) await sleep(pauseMs, signal);
    if (talks.length > 0) await speakViaController(talks, signal);
  };

  useEffect(() => {
    cancelScript();
    lastStatusRef.current = 'idle';
    lastReactionKeyRef.current = 0;
    reactingRef.current = false;
    speakingRef.current = false;
    setTutorOpen(false);
    setTutorMounted(false);
    setChatOwnsVoice(false);
    setVoiceBeats(resolved.framing);
    setActiveBeatIndex(voiceOn ? -1 : 0);
    setSpeechError(null);
    setAvatarState('idle');
    setDirectSpeech(false);
    wrongAttemptRef.current = 0;
    fetchGenRef.current += 1;
    if (voiceOn && resolved.framing[0]) {
      prefetchCoachBeat(resolved.framing[0]);
      if (resolved.framing[1]) prefetchCoachBeat(resolved.framing[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- framing via framingKey
  }, [framingKey, blockId, blockType]);

  // Keep chat mounted after first open so closing X does not wipe the conversation.
  useEffect(() => {
    if (tutorOpen) setTutorMounted(true);
  }, [tutorOpen]);

  useEffect(() => {
    if (!voiceOn || !resolved.framing[0]) return;
    if (reactingRef.current) return;
    prefetchCoachBeat(resolved.framing[0]);
    if (resolved.framing[1]) prefetchCoachBeat(resolved.framing[1]);
  }, [voiceOn, framingKey, resolved.framing]);

  useEffect(() => {
    if (!showTutor) return;

    const statusChanged = status !== lastStatusRef.current;
    const reactionBumped =
      reactionKey !== lastReactionKeyRef.current && reactionKey > 0;
    if (!statusChanged && !reactionBumped) return;

    lastStatusRef.current = status;
    lastReactionKeyRef.current = reactionKey;

    // pulseCheckpointOutcome briefly sets idle — ignore so we don't clear the reaction.
    if (status === 'idle') return;

    // Ignore echo bumps that land right after we already started this outcome.
    const now = Date.now();
    if (
      !statusChanged &&
      reactionBumped &&
      lastStartedOutcomeRef.current === status &&
      now - lastStartedAtRef.current < 400
    ) {
      return;
    }

    lastStartedOutcomeRef.current = status;
    lastStartedAtRef.current = now;

    if (status === 'wrong') {
      wrongAttemptRef.current += 1;
      const fetchGen = ++fetchGenRef.current;
      void runLiveOutcome('wrong', fetchGen);
      return;
    }
    if (status === 'correct' || status === 'done') {
      const fetchGen = ++fetchGenRef.current;
      void runLiveOutcome('correct', fetchGen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scripts via keys
  }, [status, reactionKey, showTutor, voiceOn, onWrongKey, onCorrectKey]);

  useEffect(() => {
    return () => {
      cancelScript();
      stopCoachSpeech();
    };
  }, [blockId]);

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

  useEffect(() => {
    if (!useSharedCoachFrame || !lessonCoach) return;
    lessonCoach.syncCoach({
      resetKey: tutorResetKey,
      moduleId,
      blockId,
      sectionHeading: title || instruction,
      voiceBeats,
      activeBeatIndex: voiceBeats.length ? activeBeatIndex : -1,
      avatarState,
      avatarReactionKey,
      speechError: practiceVoiceOn ? speechError : null,
      onCelebrateComplete: finishAvatarReaction,
      onAvatarStateChange: handleAvatarStateChange,
      onChatVoiceActive: setChatOwnsVoice,
      readingWhileWaiting: true,
    });
  }, [
    useSharedCoachFrame,
    lessonCoach,
    tutorResetKey,
    moduleId,
    blockId,
    title,
    instruction,
    voiceBeats,
    activeBeatIndex,
    avatarState,
    avatarReactionKey,
    practiceVoiceOn,
    speechError,
    finishAvatarReaction,
    handleAvatarStateChange,
  ]);

  useEffect(() => {
    if (!useSharedCoachFrame || !lessonCoach) return;
    setTutorOpen(lessonCoach.tutorOpen);
  }, [useSharedCoachFrame, lessonCoach, lessonCoach?.tutorOpen]);

  const narration =
    showTutor && practiceVoiceOn && voiceBeats.length >= 1 && !directSpeech ? (
      <CoachNarrationController
        beats={voiceBeats}
        narrationOn={practiceVoiceOn}
        onSpeakingProgress={(index) => setActiveBeatIndex(index)}
        onError={setSpeechError}
        onNarrationStart={() => {
          speakingRef.current = true;
          // Keep wrong/correct clip — never stomp with talking mid-reaction.
          setAvatarState((s) => {
            if (reactingRef.current || s === 'wrong' || s === 'correct') {
              return s;
            }
            return 'talking';
          });
        }}
        onBeatGap={() => {
          speakingRef.current = false;
          setAvatarState((s) => {
            if (reactingRef.current || s === 'correct' || s === 'wrong') {
              return s;
            }
            return 'reading';
          });
        }}
        onNarrationEnd={() => {
          speakingRef.current = false;
          setAvatarState((s) => {
            if (reactingRef.current || s === 'correct' || s === 'wrong') {
              return s;
            }
            return 'reading';
          });
          const waiter = talkWaiterRef.current;
          talkWaiterRef.current = null;
          waiter?.();
        }}
        onNarrationComplete={() => {
          setAvatarState((s) => {
            if (reactingRef.current || s === 'correct' || s === 'wrong') {
              return s;
            }
            return 'idle';
          });
        }}
      />
    ) : null;

  // Editor preview: no learner chrome, no overflow trap that hides the live activity.
  if (variant === 'admin') {
    return (
      <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-visible">
        {children}
      </div>
    );
  }

  // Shared lesson frame owns panel + centering.
  if (useSharedCoachFrame) {
    return (
      <div
        className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
        data-coach-practice={blockType || 'practice'}
        onPointerDownCapture={unlockCoachAudio}
        onKeyDownCapture={unlockCoachAudio}
      >
        <div
          className={cn(
            'min-h-0 min-w-0 flex-1 overflow-y-auto',
            'pb-[calc(4.75rem+7.5rem+env(safe-area-inset-bottom,0px))]',
          )}
        >
          {children}
        </div>
        {narration}
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
      data-coach-practice={blockType || 'practice'}
      onPointerDownCapture={showTutor ? unlockCoachAudio : undefined}
      onKeyDownCapture={showTutor ? unlockCoachAudio : undefined}
    >
      <div className="relative flex min-h-0 w-full flex-1 overflow-hidden">
        <div
          className={cn(
            'min-h-0 min-w-0 flex-1 overflow-y-auto',
            'pb-[calc(4.75rem+7.5rem+env(safe-area-inset-bottom,0px))]',
            'transition-[padding] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;',
          )}
          style={{
            paddingLeft:
              showTutor && tutorOpen ? COACH_CONTENT_MIRROR_PAD : 0,
            ['--lesson-content-max' as string]: `${
              showTutor && tutorOpen
                ? COACH_CONTENT_MAX_OPEN
                : COACH_CONTENT_MAX
            }px`,
          }}
        >
          {children}
        </div>

        {showTutor ? (
          <>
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
                    blockId={blockId}
                    sectionHeading={title || instruction}
                    open={tutorOpen}
                    onClose={() => setTutorOpen(false)}
                    voiceBeats={voiceBeats}
                    activeBeatIndex={voiceBeats.length ? activeBeatIndex : -1}
                    avatarState={avatarState}
                    onCelebrateComplete={finishAvatarReaction}
                    onAvatarStateChange={handleAvatarStateChange}
                    onChatVoiceActive={setChatOwnsVoice}
                    readingWhileWaiting
                  />
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {showTutor ? (
          <>
            {narration}
            {!tutorOpen ? (
              <CoachDock
                beats={voiceBeats}
                activeBeatIndex={voiceBeats.length ? activeBeatIndex : -1}
                speechError={practiceVoiceOn ? speechError : null}
                avatarState={avatarState}
                avatarReactionKey={avatarReactionKey}
                onCelebrateComplete={finishAvatarReaction}
                onOpenChat={() => {
                  unlockCoachAudio();
                  setTutorMounted(true);
                  setTutorOpen(true);
                }}
              />
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
