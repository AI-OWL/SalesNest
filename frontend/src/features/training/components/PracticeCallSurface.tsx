'use client';

import { Loader2, Mic, MicOff, PhoneOff, ShieldCheck } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  resolvePracticeCallStatus,
  type PracticeCallStatus,
} from '@/features/training/components/PracticePersonaCard';
import { cn } from '@/lib/utils';

const FRUSTRATION_LABELS = ['Calm', 'Annoyed', 'Irritated', 'Frustrated', 'Hostile', 'Disengaged'];
const FRUSTRATION_COLORS = ['#22C55E', '#84CC16', '#F59E0B', '#F97316', '#EF4444', '#991B1B'];

const STATUS_COPY: Record<PracticeCallStatus, string> = {
  listening: 'Listening',
  speaking: 'Speaking',
  thinking: 'Thinking',
  'your-turn': 'Your turn',
};

function getInitials(name: string): string {
  if (!name.trim()) return 'P';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function formatCallTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export type PracticeCallSurfaceProps = {
  personaName: string;
  sessionTime: number;
  sessionCallDirection: 'inbound' | 'outbound' | null;
  sessionTrainingCase: 'worst_case' | 'typical' | 'best_case' | null;
  frustrationLevel: number;
  frustrationCallLost: boolean;
  userSpeechActive: boolean;
  isAIThinking: boolean;
  isAISpeaking: boolean;
  isLocalPlaybackActive: boolean;
  isRecording: boolean;
  isMuted: boolean;
  isConnected: boolean;
  isEnding: boolean;
  micLevel: number;
  onExit: () => void;
  onToggleMute: () => void;
  onEndCall: () => void;
  exitLabel?: string;
};

function CallWaveform({
  isAISpeaking,
  isUserLive,
  isConnected,
  micLevel,
}: {
  isAISpeaking: boolean;
  isUserLive: boolean;
  isConnected: boolean;
  micLevel: number;
}) {
  return (
    <div className="flex h-[72px] items-center justify-center gap-[3px] px-2" aria-hidden>
      {Array.from({ length: 36 }).map((_, i) => {
        const barPhase = (i * 0.42) % (Math.PI * 2);
        const spectrum = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(barPhase));
        const userHeight = isUserLive ? `${6 + micLevel * 44 * spectrum}px` : undefined;
        const greenAlpha = isUserLive ? 0.2 + Math.min(1, micLevel * 1.1) * 0.75 : 0;

        return (
          <div
            key={i}
            className={cn(
              'w-1 rounded-full transition-[height] duration-75 ease-out',
              isAISpeaking && 'practice-call-wave-bar',
            )}
            style={{
              background: isAISpeaking
                ? 'color-mix(in oklab, var(--blue) 78%, transparent)'
                : isUserLive
                  ? `rgb(34 197 94 / ${greenAlpha})`
                  : isConnected
                    ? 'color-mix(in oklab, var(--t3) 45%, transparent)'
                    : 'color-mix(in oklab, var(--t3) 25%, transparent)',
              animationDelay: isAISpeaking ? `${i * 0.04}s` : undefined,
              height: isAISpeaking ? undefined : isUserLive ? userHeight : '6px',
            }}
          />
        );
      })}
    </div>
  );
}

export function PracticeCallSurface({
  personaName,
  sessionTime,
  sessionCallDirection,
  sessionTrainingCase,
  frustrationLevel,
  frustrationCallLost,
  userSpeechActive,
  isAIThinking,
  isAISpeaking,
  isLocalPlaybackActive,
  isRecording,
  isMuted,
  isConnected,
  isEnding,
  micLevel,
  onExit,
  onToggleMute,
  onEndCall,
  exitLabel = 'Exit',
}: PracticeCallSurfaceProps) {
  const callStatus = isMuted
    ? null
    : resolvePracticeCallStatus({
        userSpeechActive,
        isAIThinking,
        isAISpeaking,
        isLocalPlaybackActive,
      });
  const prospectSpeaking = isAISpeaking || isLocalPlaybackActive;
  const userLive =
    isConnected && isRecording && !isMuted && !prospectSpeaking && !isAIThinking;
  const moodLevel = Math.min(Math.max(frustrationLevel, 0), 5);
  const moodLabel = FRUSTRATION_LABELS[moodLevel];
  const moodColor = FRUSTRATION_COLORS[moodLevel];

  const hintText = isMuted
    ? 'Microphone muted — unmute to speak'
    : prospectSpeaking
      ? 'Prospect is speaking…'
      : callStatus === 'your-turn'
        ? 'Your turn — respond naturally'
        : callStatus === 'thinking'
          ? 'Prospect is considering your point…'
          : 'Speak clearly — Hatch is listening';

  const trainingCaseLabel =
    sessionTrainingCase === 'worst_case'
      ? 'Worst case'
      : sessionTrainingCase === 'best_case'
        ? 'Best case'
        : sessionTrainingCase === 'typical'
          ? 'Typical drill'
          : null;

  return (
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-[color:var(--bg)] font-sans antialiased not-italic">
      {isEnding ? (
        <div
          className="absolute inset-0 z-50 flex flex-col bg-[color:var(--bg)]"
          aria-live="polite"
          aria-busy="true"
        >
          <RouteMorphLoading label="Ending call…" variant="embedded" />
        </div>
      ) : null}

      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_92%,var(--bg))] px-4 py-3 backdrop-blur-sm sm:px-6">
        <button
          type="button"
          onClick={onExit}
          disabled={isEnding}
          className="text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] disabled:opacity-50"
        >
          {exitLabel}
        </button>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              'size-2 rounded-full',
              isRecording ? 'bg-emerald-500 animate-pulse' : 'bg-[color:var(--t3)]',
            )}
            aria-hidden
          />
          <span className="text-[13px] font-semibold tracking-tight text-[color:var(--t1)]">
            Practice call
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--t3)]">
          <ShieldCheck className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <span className="hidden sm:inline">Secure session</span>
        </div>
      </header>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6">
        <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_24px_64px_-32px_rgba(0,0,0,0.45)] dark:shadow-[0_24px_64px_-32px_rgba(0,0,0,0.65)]">
          <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s2)_55%,var(--s1))] px-6 py-5 text-center">
            <div className="relative mx-auto w-fit">
              {prospectSpeaking ? (
                <>
                  <div className="absolute -inset-3 animate-ping rounded-full bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] opacity-40" />
                  <div className="absolute -inset-1.5 animate-pulse rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] opacity-50" />
                </>
              ) : null}
              {isAIThinking && !prospectSpeaking ? (
                <div className="absolute -inset-1.5">
                  <div className="size-full animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
                </div>
              ) : null}
              <Avatar
                className={cn(
                  'relative size-[88px] border-[3px] shadow-md',
                  prospectSpeaking ? 'border-[color:var(--blue)]' : 'border-[color:var(--line2)]',
                )}
              >
                <AvatarFallback className="bg-[color:var(--blue)] text-2xl font-bold text-white">
                  {getInitials(personaName)}
                </AvatarFallback>
              </Avatar>
            </div>

            <h1 className="mt-4 text-[1.35rem] font-semibold tracking-tight text-[color:var(--t1)]">
              {personaName || 'Prospect'}
            </h1>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">Practice prospect · AI role-play</p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {isMuted ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  <MicOff className="size-3" aria-hidden />
                  Muted
                </span>
              ) : callStatus ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                    callStatus === 'speaking'
                      ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--blue)]'
                      : callStatus === 'your-turn'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
                  )}
                >
                  {callStatus === 'listening' ? <Mic className="size-3" aria-hidden /> : null}
                  {STATUS_COPY[callStatus]}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]">
                <span className="size-1.5 rounded-full" style={{ background: moodColor }} aria-hidden />
                {moodLabel}
              </span>
            </div>
          </div>

          <div className="px-6 py-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Duration
            </p>
            <p className="mt-1 font-mono text-[2.75rem] font-semibold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">
              {formatCallTime(sessionTime)}
            </p>

            <div className="mt-5">
              <CallWaveform
                isAISpeaking={prospectSpeaking}
                isUserLive={userLive}
                isConnected={isConnected}
                micLevel={micLevel}
              />
            </div>

            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{hintText}</p>

            {(sessionCallDirection || trainingCaseLabel) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {sessionCallDirection ? (
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1 text-[11px] font-medium capitalize text-[color:var(--t2)]">
                    {sessionCallDirection === 'inbound' ? 'Inbound' : 'Outbound'}
                  </span>
                ) : null}
                {trainingCaseLabel ? (
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1 text-[11px] font-medium text-[color:var(--t2)]">
                    {trainingCaseLabel}
                  </span>
                ) : null}
              </div>
            )}

            <div
              className="mx-auto mt-4 flex h-1 max-w-[200px] gap-0.5"
              role="progressbar"
              aria-valuenow={moodLevel}
              aria-valuemin={0}
              aria-valuemax={5}
              aria-label={`${personaName} engagement`}
            >
              {[0, 1, 2, 3, 4].map((seg) => (
                <div
                  key={seg}
                  className="h-full flex-1 rounded-full bg-[color:var(--line2)] transition-colors duration-300"
                  style={moodLevel > seg ? { background: FRUSTRATION_COLORS[seg + 1] } : undefined}
                />
              ))}
            </div>
          </div>
        </div>

        {frustrationCallLost ? (
          <div
            className="mt-4 flex w-full max-w-[440px] items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 animate-in fade-in duration-300"
            role="alert"
          >
            <PhoneOff className="mt-0.5 size-4 shrink-0 text-red-500 dark:text-red-400" aria-hidden />
            <p className="m-0 text-[13px] leading-snug text-[color:var(--t2)]">
              The prospect ended the call. Check your report for details.
            </p>
          </div>
        ) : null}
      </main>

      <footer className="relative z-10 shrink-0 border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_94%,var(--bg))] px-6 py-5 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[440px] items-center justify-center gap-10">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              disabled={!isConnected || isEnding}
              className={cn(
                'flex size-[3.25rem] items-center justify-center rounded-full border-2 transition-all',
                isMuted
                  ? 'border-amber-500/45 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
                (!isConnected || isEnding) && 'cursor-not-allowed opacity-40',
              )}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            </button>
            <span className="text-[11px] font-medium text-[color:var(--t2)]">
              {isMuted ? 'Unmute' : 'Mute'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onEndCall}
              disabled={isEnding}
              className={cn(
                'flex size-[3.25rem] items-center justify-center rounded-full bg-red-600 text-white shadow-[0_4px_16px_rgba(220,38,38,0.32)] transition-all hover:bg-red-500 active:scale-[0.98]',
                isEnding && 'cursor-wait opacity-90',
              )}
              aria-label="End call"
            >
              {isEnding ? (
                <Loader2 className="size-5 animate-spin text-white" aria-hidden />
              ) : (
                <PhoneOff className="size-5" aria-hidden />
              )}
            </button>
            <span className="text-[11px] font-medium text-[color:var(--t2)]">End call</span>
          </div>
        </div>
      </footer>

      <style jsx global>{`
        @keyframes practiceCallWave {
          0%,
          100% {
            height: 6px;
          }
          50% {
            height: 48px;
          }
        }
        .practice-call-wave-bar {
          animation: practiceCallWave 1.2s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
