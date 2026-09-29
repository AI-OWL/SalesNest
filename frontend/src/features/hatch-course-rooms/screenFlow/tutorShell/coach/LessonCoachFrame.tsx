'use client';

/**
 * Persistent left coach panel for the whole lesson flow.
 * Nested TutorReadShell / CoachPracticeChrome skip their own panel when this is present
 * and sync voice/avatar state into the shared frame instead.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';
import { CoachDock } from './CoachDock';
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
import type { TutorAvatarState } from './TutorAvatar';
import { unlockCoachAudio } from './speakBeats';
import { TUTOR_ASK_HINT, TUTOR_POST_EXPLAIN_INVITE } from './tutorInvites';

export type LessonCoachSync = {
  resetKey: string;
  moduleId?: string;
  blockId?: string;
  sectionHeading?: string;
  /** Current paginated page body — tutor Q&A must not use the rest of the block. */
  screenText?: string;
  voiceBeats: string[];
  activeBeatIndex: number;
  avatarState: TutorAvatarState;
  avatarReactionKey?: number;
  speechError?: string | null;
  /** After explain finishes — dock invites the learner to ask questions. */
  offerChatInvite?: boolean;
  onCelebrateComplete?: () => void;
  onAvatarStateChange?: (state: TutorAvatarState) => void;
  onChatVoiceActive?: (active: boolean) => void;
  /** Dock uses reading pose while waiting for voice (practice only). */
  readingWhileWaiting?: boolean;
};

type LessonCoachFrameContextValue = {
  /** True when an outer LessonCoachFrame owns the panel. */
  active: true;
  tutorOpen: boolean;
  setTutorOpen: (open: boolean) => void;
  syncCoach: (next: LessonCoachSync | null) => void;
};

const LessonCoachFrameContext =
  createContext<LessonCoachFrameContextValue | null>(null);

export function useLessonCoachFrame(): LessonCoachFrameContextValue | null {
  return useContext(LessonCoachFrameContext);
}

const EMPTY_SYNC: LessonCoachSync = {
  resetKey: 'lesson',
  voiceBeats: [],
  activeBeatIndex: -1,
  avatarState: 'idle',
  offerChatInvite: false,
};

export function LessonCoachFrame({
  children,
  enabled = true,
  moduleId,
}: {
  children: ReactNode;
  /** When false, render children only (assessment / arena call). */
  enabled?: boolean;
  moduleId?: string;
}) {
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorMounted, setTutorMounted] = useState(false);
  const [sync, setSync] = useState<LessonCoachSync>(EMPTY_SYNC);
  /** After the learner chats, dock shows chat preview — not old lesson beats. */
  const [chatSessionActive, setChatSessionActive] = useState(false);
  const [conversationPreview, setConversationPreview] = useState<string | null>(
    null,
  );

  // Keep the panel mounted after the first open so chat history + voice session
  // survive close (X). Unmounting was wiping the conversation and resuming
  // lesson narration of the old beats.
  useEffect(() => {
    if (tutorOpen) setTutorMounted(true);
  }, [tutorOpen]);

  // New lesson/block → close panel; chat remounts via resetKey on the panel.
  useEffect(() => {
    setTutorOpen(false);
    setChatSessionActive(false);
    setConversationPreview(null);
  }, [sync.resetKey]);

  const syncCoach = useCallback((next: LessonCoachSync | null) => {
    setSync(next ?? EMPTY_SYNC);
  }, []);

  const handleChatVoiceActive = useCallback(
    (active: boolean) => {
      if (active) setChatSessionActive(true);
      sync.onChatVoiceActive?.(active);
    },
    [sync],
  );

  const handleConversationPreview = useCallback((text: string | null) => {
    setConversationPreview(text);
    if (text) setChatSessionActive(true);
  }, []);

  const ctx = useMemo<LessonCoachFrameContextValue>(
    () => ({
      active: true,
      tutorOpen,
      setTutorOpen,
      syncCoach,
    }),
    [tutorOpen, syncCoach],
  );

  if (!enabled) {
    return <>{children}</>;
  }

  const heading = sync.sectionHeading?.trim() || 'Ask your coach';
  const beats = sync.voiceBeats ?? [];
  const activeBeatIndex = beats.length ? sync.activeBeatIndex : -1;
  const liveLessonLine =
    beats.length > 0 &&
    activeBeatIndex >= 0 &&
    (sync.avatarState === 'talking' ||
      sync.avatarState === 'wrong' ||
      sync.avatarState === 'correct' ||
      sync.avatarState === 'reading');
  const showInvite =
    Boolean(sync.offerChatInvite) && !chatSessionActive && !liveLessonLine;
  const dockPreview = liveLessonLine
    ? null
    : conversationPreview?.trim()
      ? conversationPreview
      : showInvite
        ? TUTOR_POST_EXPLAIN_INVITE
        : null;
  const askHint = TUTOR_ASK_HINT;

  return (
    <LessonCoachFrameContext.Provider value={ctx}>
      <div
        className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
        data-lesson-coach-frame
        onPointerDownCapture={unlockCoachAudio}
        onKeyDownCapture={unlockCoachAudio}
      >
        <div className="relative flex min-h-0 w-full flex-1 overflow-hidden">
          {/*
            Mirror most of the panel width as padding-left so mx-auto content
            stays near the viewport midline. When open, shave a little pad and
            widen --lesson-content-max so the column feels less empty on the left.
          */}
          <div
            className={cn(
              'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden',
              'transition-[padding] duration-200 ease-&lsqb;cubic-bezier(0.25,0.1,0.25,1)&rsqb;',
            )}
            style={{
              paddingLeft: tutorOpen ? COACH_CONTENT_MIRROR_PAD : 0,
              ['--lesson-content-max' as string]: `${
                tutorOpen ? COACH_CONTENT_MAX_OPEN : COACH_CONTENT_MAX
              }px`,
            }}
          >
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
              {children}
            </div>
          </div>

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
                  key={sync.resetKey}
                  resetKey={sync.resetKey}
                  moduleId={sync.moduleId ?? moduleId}
                  blockId={sync.blockId}
                  sectionHeading={heading}
                  screenText={sync.screenText}
                  open={tutorOpen}
                  onClose={() => setTutorOpen(false)}
                  voiceBeats={beats}
                  activeBeatIndex={activeBeatIndex}
                  avatarState={sync.avatarState}
                  onCelebrateComplete={sync.onCelebrateComplete}
                  onAvatarStateChange={sync.onAvatarStateChange}
                  onChatVoiceActive={handleChatVoiceActive}
                  onConversationPreview={handleConversationPreview}
                  readingWhileWaiting={Boolean(sync.readingWhileWaiting)}
                />
              </div>
            ) : null}
          </div>

          {!tutorOpen ? (
            <CoachDock
              beats={dockPreview && !liveLessonLine ? [] : beats}
              activeBeatIndex={
                dockPreview && !liveLessonLine ? 0 : activeBeatIndex
              }
              previewText={dockPreview}
              askHint={askHint}
              speechError={sync.speechError ?? null}
              avatarState={
                sync.readingWhileWaiting && sync.avatarState === 'thinking'
                  ? 'reading'
                  : sync.avatarState
              }
              avatarReactionKey={sync.avatarReactionKey ?? 0}
              onCelebrateComplete={sync.onCelebrateComplete}
              onOpenChat={() => {
                unlockCoachAudio();
                setTutorMounted(true);
                setTutorOpen(true);
              }}
            />
          ) : null}
        </div>
      </div>
    </LessonCoachFrameContext.Provider>
  );
}
