'use client';

/**
 * Shared Meet-style voice call chrome — full-stage layout (not a small card).
 * Uses app theme tokens so it matches Hatch. Training Hub can reuse this surface.
 *
 * Sits inside the lesson shell; pass onExit for Leave (assessment + Training Hub).
 * Mute/End + You PiP dock just above the lesson footer.
 */

import { Loader2, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  resolvePracticeCallStatus,
  type PracticeCallStatus,
} from '@/features/training/components/PracticePersonaCard';
import { PersonaPortrait } from '@/features/practice-personas/PersonaPortrait';

function formatCallTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

const STATUS_COPY: Record<PracticeCallStatus, string> = {
  listening: 'Listening',
  speaking: 'Speaking',
  thinking: 'Thinking…',
  'your-turn': 'Your turn',
};

export type MeetStyleCallSurfaceProps = {
  personaName: string;
  portraitUrl?: string | null;
  sessionTime: number;
  sessionCallDirection?: 'inbound' | 'outbound' | null;
  sessionTrainingCase?: 'worst_case' | 'typical' | 'best_case' | null;
  meetingLabel?: string;
  frustrationCallLost?: boolean;
  userSpeechActive: boolean;
  isAIThinking: boolean;
  isAISpeaking: boolean;
  isMuted: boolean;
  isConnected: boolean;
  isEnding?: boolean;
  onToggleMute: () => void;
  onEndCall: () => void;
  /** Leave without finishing the scored handoff (hang up + abort). */
  onExit?: () => void;
  exitLabel?: string;
  /** Optional live ambient HUD controls (never mutate persisted CallSetupConfig). */
  ambientLabel?: string | null;
  ambientMuted?: boolean;
  ambientVolume?: number;
  onToggleAmbientMute?: () => void;
  onAmbientVolumeChange?: (volume: number) => void;
  className?: string;
};

export function MeetStyleCallSurface({
  personaName,
  portraitUrl,
  sessionTime,
  sessionCallDirection = null,
  sessionTrainingCase = null,
  meetingLabel = 'Practice call',
  frustrationCallLost = false,
  userSpeechActive,
  isAIThinking,
  isAISpeaking,
  isMuted,
  isConnected,
  isEnding = false,
  onToggleMute,
  onEndCall,
  onExit,
  exitLabel = 'Leave',
  ambientLabel = null,
  ambientMuted = false,
  ambientVolume = 0.75,
  onToggleAmbientMute,
  onAmbientVolumeChange,
  className,
}: MeetStyleCallSurfaceProps) {
  const callStatus = isMuted
    ? null
    : resolvePracticeCallStatus({
        userSpeechActive,
        isAIThinking,
        isAISpeaking,
        isLocalPlaybackActive: isAISpeaking,
      });

  const prospectSpeaking = isAISpeaking;
  const youSpeaking = Boolean(userSpeechActive && !isMuted);
  const displayName = personaName || 'Prospect';

  const trainingCaseLabel =
    sessionTrainingCase === 'worst_case'
      ? 'Worst case'
      : sessionTrainingCase === 'best_case'
        ? 'Best case'
        : sessionTrainingCase === 'typical'
          ? 'Typical drill'
          : null;

  const statusHint = isMuted
    ? 'You are muted'
    : prospectSpeaking
      ? `${displayName} is speaking`
      : callStatus
        ? STATUS_COPY[callStatus]
        : 'Connected';

  return (
    <div
      className={cn(
        'relative flex min-h-0 flex-1 flex-col overflow-hidden',
        'bg-[color:var(--s1)] font-sans antialiased',
        className,
      )}
    >
      {/* Full-bleed stage */}
      <div
        className={cn(
          'absolute inset-0 flex flex-col items-center justify-center',
          prospectSpeaking && 'ring-2 ring-inset ring-[color:var(--blue)]',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,color-mix(in_oklab,var(--blue)_14%,transparent),transparent_68%)]"
          aria-hidden
        />

        <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 bg-gradient-to-b from-[color:var(--s2)]/80 via-[color:var(--s2)]/25 to-transparent px-4 pb-10 pt-3 sm:px-5 sm:pt-4">
          <div className="min-w-0">
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                disabled={isEnding}
                className="mb-1.5 rounded-lg px-2 py-1 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
              >
                {exitLabel}
              </button>
            ) : null}
            <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)] sm:text-sm">
              {meetingLabel}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
              {sessionCallDirection ? (
                <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)]/80 px-1.5 py-0.5 capitalize">
                  {sessionCallDirection === 'inbound' ? 'Inbound' : 'Outbound'}
                </span>
              ) : null}
              {trainingCaseLabel ? (
                <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)]/80 px-1.5 py-0.5">
                  {trainingCaseLabel}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-sn-xs tabular-nums text-[color:var(--t2)]">
              {formatCallTime(sessionTime)}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                isConnected
                  ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))] text-[color:var(--blue)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  isConnected ? 'animate-pulse bg-[color:var(--blue)]' : 'bg-[color:var(--t3)]',
                )}
              />
              {isConnected ? 'Live' : 'Connecting'}
            </span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center px-6 pb-24">
          <div className="relative">
            {prospectSpeaking ? (
              <>
                <span className="pointer-events-none absolute -inset-6 animate-ping rounded-full bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]" />
                <span className="pointer-events-none absolute -inset-3 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]" />
              </>
            ) : null}
            {isAIThinking && !prospectSpeaking ? (
              <span className="pointer-events-none absolute -inset-3 animate-spin rounded-full border-[3px] border-transparent border-t-[color:var(--blue)]" />
            ) : null}
            <div
              className={cn(
                'relative flex size-[8.5rem] items-center justify-center overflow-hidden rounded-full text-[2.5rem] font-semibold tracking-tight sm:size-[10.5rem] sm:text-[3rem]',
                prospectSpeaking
                  ? 'bg-[color:var(--blue)] text-white shadow-[0_0_0_8px_color-mix(in_oklab,var(--blue)_16%,transparent)]'
                  : 'bg-[color:var(--s4)] text-[color:var(--t1)] shadow-[0_16px_40px_-18px_rgba(0,0,0,0.45)] ring-1 ring-[color:var(--line2)]',
              )}
            >
              <PersonaPortrait
                name={displayName}
                portraitUrl={portraitUrl}
                className="size-full text-[2.5rem] sm:text-[3rem]"
              />
            </div>
          </div>

          <h1 className="mt-6 text-center text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl">
            {displayName}
          </h1>
          <p className="mt-1.5 text-center text-sn-sm text-[color:var(--t2)]">{statusHint}</p>
        </div>

        {frustrationCallLost ? (
          <div
            className="absolute inset-x-3 top-[4.5rem] z-30 mx-auto flex max-w-lg items-start gap-3 rounded-xl border border-[hsl(var(--destructive)/0.3)] bg-[color:var(--s1)]/95 px-4 py-3 shadow-lg backdrop-blur-sm sm:inset-x-5"
            role="alert"
          >
            <PhoneOff
              className="mt-0.5 size-4 shrink-0 text-[hsl(var(--destructive))]"
              aria-hidden
            />
            <p className="m-0 text-sn-sm leading-snug text-[color:var(--t2)]">
              The prospect ended the call. Your report will include what triggered it.
            </p>
          </div>
        ) : null}
      </div>

      {/* Floating controls — Ambient HUD left, Mute/End center, You bottom-right */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 grid grid-cols-[1fr_auto_1fr] items-end gap-2 px-3 pb-2 pt-1 sm:px-4 sm:pb-3">
        <div className="pointer-events-auto flex items-center">
          {onToggleAmbientMute ? (
            <div className="flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/92 px-3 py-1.5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)] backdrop-blur-md">
              <button
                type="button"
                onClick={onToggleAmbientMute}
                className="flex size-7 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                aria-label={ambientMuted ? 'Unmute background audio' : 'Mute background audio'}
                title={ambientMuted ? 'Unmute background audio' : 'Mute background audio'}
              >
                {ambientMuted ? (
                  <VolumeX className="size-4 text-[color:var(--t3)]" aria-hidden />
                ) : (
                  <Volume2 className="size-4 text-[color:var(--blue)]" aria-hidden />
                )}
              </button>
              {ambientLabel ? (
                <span className="hidden text-sn-xs font-medium text-[color:var(--t2)] sm:inline">
                  {ambientLabel}
                </span>
              ) : null}
              {onAmbientVolumeChange ? (
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ambientMuted ? 0 : Math.round(ambientVolume * 100)}
                  onChange={(e) => onAmbientVolumeChange(Number(e.target.value) / 100)}
                  aria-label="Background audio volume"
                  className="hidden h-1.5 w-16 cursor-pointer accent-[color:var(--blue)] sm:block"
                />
              ) : null}
            </div>
          ) : (
            <div aria-hidden />
          )}
        </div>

        <div className="pointer-events-auto flex items-center justify-center gap-3 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/95 px-3.5 py-2.5 shadow-[0_12px_36px_-14px_rgba(0,0,0,0.4)] backdrop-blur-md sm:gap-4 sm:px-4 sm:py-3">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              disabled={!isConnected || isEnding}
              className={cn(
                'flex size-11 items-center justify-center rounded-full transition-colors sm:size-12',
                isMuted
                  ? 'bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))] hover:opacity-90'
                  : 'border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] hover:bg-[color:var(--s4)]',
                (!isConnected || isEnding) && 'cursor-not-allowed opacity-40',
              )}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            </button>
            <span className="text-sn-xs font-medium text-[color:var(--t3)]">
              {isMuted ? 'Unmute' : 'Mute'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={onEndCall}
              disabled={isEnding}
              className={cn(
                'flex size-11 items-center justify-center rounded-full',
                'bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))]',
                'shadow-[0_4px_14px_hsl(var(--destructive)/0.28)] transition-opacity hover:opacity-90 sm:size-12',
                isEnding && 'cursor-wait opacity-90',
              )}
              aria-label="End call"
            >
              {isEnding ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                <PhoneOff className="size-5" aria-hidden />
              )}
            </button>
            <span className="text-sn-xs font-medium text-[color:var(--t3)]">End</span>
          </div>
        </div>

        <div className="pointer-events-auto flex justify-end">
          <div
            className={cn(
              'relative flex h-[5.25rem] w-[10.5rem] flex-col items-center justify-center overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] sm:h-[6.25rem] sm:w-[12.5rem]',
              'shadow-[0_10px_28px_-12px_rgba(0,0,0,0.4)]',
              youSpeaking &&
                'ring-2 ring-[color:var(--blue)] ring-offset-2 ring-offset-[color:var(--s1)]',
            )}
          >
            <div
              className={cn(
                'relative flex size-11 items-center justify-center rounded-full text-sm font-semibold sm:size-12 sm:text-base',
                youSpeaking
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'bg-[color:var(--s4)] text-[color:var(--t1)]',
              )}
            >
              Y
              {youSpeaking ? (
                <span className="pointer-events-none absolute -inset-1.5 animate-ping rounded-full bg-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]" />
              ) : null}
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-[color:var(--s2)] to-transparent px-2.5 pb-1.5 pt-4">
              <span className="truncate text-sn-xs font-medium text-[color:var(--t1)]">You</span>
              {isMuted ? (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))]">
                  <MicOff className="size-2.5" aria-hidden />
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
