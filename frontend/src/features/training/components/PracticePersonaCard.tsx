'use client';

import { Mic } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { personaPortraitSrc } from '@/features/practice-personas/PersonaPortrait';
import { AIVoiceInput, type AIVoiceVisualState } from '@/components/ui/ai-voice-input';
import { cn } from '@/lib/utils';

const FRUSTRATION_LABELS = ['Calm', 'Annoyed', 'Irritated', 'Frustrated', 'Hostile', 'Disengaged'];
const FRUSTRATION_COLORS = ['#22C55E', '#84CC16', '#F59E0B', '#F97316', '#EF4444', '#991B1B'];

export type PracticeCallStatus = 'listening' | 'speaking' | 'thinking' | 'your-turn';

function getInitials(name: string): string {
  if (!name.trim()) return 'H';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

const STATUS_COPY: Record<PracticeCallStatus, string> = {
  listening: 'Listening',
  speaking: 'Speaking',
  thinking: 'Thinking',
  'your-turn': 'Your turn',
};

type LiveProps = {
  variant: 'live';
  name: string;
  status: PracticeCallStatus;
  frustrationLevel: number;
  active?: boolean;
  thinking?: boolean;
  /** Borderless, spacious layout for the core call screen. */
  minimal?: boolean;
  /** Short context line under the name, e.g. "AI buyer · Cold call". */
  subtitle?: string;
};

type SummaryProps = {
  variant: 'summary';
  name: string;
  subtitle?: string;
  meta?: string;
  scenarioTitle?: string;
  portraitUrl?: string;
};

export type PracticePersonaCardProps = LiveProps | SummaryProps;

export function PracticePersonaCard(props: PracticePersonaCardProps) {
  if (props.variant === 'summary') {
    const { name, subtitle, meta, scenarioTitle, portraitUrl } = props;
    const portrait = personaPortraitSrc(name, portraitUrl);
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-[color:var(--s2)]/50 px-5 py-4">
        <Avatar className="h-14 w-14 shrink-0">
          {portrait ? <AvatarImage src={portrait} alt="" /> : null}
          <AvatarFallback className="bg-[color:var(--blue)] text-base font-semibold text-white">
            {getInitials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sn-md font-semibold text-[color:var(--t1)]">{name}</p>
          {subtitle ? (
            <p className="mt-0.5 truncate text-sn-sm text-[color:var(--t2)]">{subtitle}</p>
          ) : null}
          {meta ? (
            <p className="mt-1 truncate text-sn-xs text-[color:var(--t3)]">{meta}</p>
          ) : null}
          {scenarioTitle ? (
            <p className="mt-1 truncate text-sn-xs text-[color:var(--t3)]">{scenarioTitle}</p>
          ) : null}
        </div>
      </div>
    );
  }

  const { name, status, frustrationLevel, active, thinking, minimal = false } = props;
  const subtitle = props.subtitle;
  const lv = Math.min(Math.max(frustrationLevel, 0), 5);
  const moodLabel = FRUSTRATION_LABELS[lv];
  const moodColor = FRUSTRATION_COLORS[lv];

  if (minimal) {
    const visualState: AIVoiceVisualState = thinking && !active
      ? 'thinking'
      : active || status === 'your-turn' || status === 'speaking'
        ? 'active'
        : 'idle';

    return (
      <div className="w-full max-w-md rounded-2xl bg-[color:var(--s2)]/45 px-6 py-8 sm:px-8 sm:py-10">
        <AIVoiceInput
          visualState={visualState}
          statusLabel={STATUS_COPY[status]}
          showMicButton={false}
          showTimer={false}
          visualizerBars={52}
          headerSlot={
            <div className="flex w-full flex-col items-center text-center">
              <div className="relative mb-5">
                {active ? (
                  <div
                    className="absolute -inset-8 rounded-full opacity-[0.14] blur-2xl"
                    style={{ background: 'var(--blue)' }}
                    aria-hidden
                  />
                ) : null}
                {thinking && !active ? (
                  <div
                    className="absolute -inset-4 animate-spin rounded-full border border-[color:var(--line2)] border-t-[color:var(--blue)]/80"
                    aria-hidden
                  />
                ) : null}
                <Avatar
                  className={cn(
                    'relative h-[6.5rem] w-[6.5rem] sm:h-[7.5rem] sm:w-[7.5rem]',
                    active && 'ring-2 ring-[color:var(--blue)]/40 ring-offset-4 ring-offset-[color:var(--bg)]',
                  )}
                >
                  <AvatarFallback className="bg-[color:var(--blue)] text-[1.75rem] font-semibold text-white sm:text-[2rem]">
                    {getInitials(name)}
                  </AvatarFallback>
                </Avatar>
              </div>

              <h2 className="text-[1.35rem] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.5rem]">
                {name || 'Prospect'}
              </h2>

              <p className="mt-1.5 text-sn-sm text-[color:var(--t3)]">
                {subtitle ?? 'AI buyer · Practice call'}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sn-xs font-semibold"
                  style={{ background: `${moodColor}1f`, color: moodColor }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: moodColor }} aria-hidden />
                  {moodLabel}
                </span>
              </div>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[360px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-6 text-center">
      <div className="relative mx-auto w-fit">
        {active ? (
          <>
            <div
              className="absolute -inset-3 animate-ping rounded-full opacity-20"
              style={{ background: 'color-mix(in oklab, var(--blue) 40%, transparent)' }}
            />
            <div
              className="absolute -inset-1.5 animate-pulse rounded-full opacity-30"
              style={{ background: 'color-mix(in oklab, var(--blue) 35%, transparent)' }}
            />
          </>
        ) : null}
        {thinking && !active ? (
          <div className="absolute -inset-1.5">
            <div className="h-full w-full animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
          </div>
        ) : null}
        <Avatar
          className={cn(
            'relative h-24 w-24 border-[3px] shadow-lg transition-colors',
            active ? 'border-[color:var(--blue)]' : 'border-[color:var(--line2)]',
          )}
        >
          <AvatarFallback className="bg-[color:var(--blue)] text-2xl font-bold text-white">
            {getInitials(name)}
          </AvatarFallback>
        </Avatar>
      </div>

      <h2 className="mt-5 text-[1.25rem] font-semibold tracking-tight text-[color:var(--t1)]">
        {name || 'Prospect'}
      </h2>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sn-sm">
        <span className="font-medium" style={{ color: moodColor }}>
          {moodLabel}
        </span>
        <span className="text-[color:var(--t3)]">·</span>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 font-medium',
            status === 'listening' ? 'text-[color:var(--t2)]' : 'text-[color:var(--blue)]',
          )}
        >
          {status === 'listening' ? <Mic className="h-3.5 w-3.5" aria-hidden /> : null}
          {STATUS_COPY[status]}
        </span>
      </div>

      <div
        className="mx-auto mt-4 flex h-1 max-w-[200px] gap-0.5"
        role="progressbar"
        aria-valuenow={lv}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-label={`${name} mood`}
      >
        {[0, 1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className="h-full flex-1 rounded-full bg-[color:var(--line2)] transition-colors duration-300"
            style={lv > seg ? { background: FRUSTRATION_COLORS[seg + 1] } : undefined}
          />
        ))}
      </div>
    </div>
  );
}

export function resolvePracticeCallStatus(input: {
  userSpeechActive: boolean;
  isAIThinking: boolean;
  isAISpeaking: boolean;
  isLocalPlaybackActive: boolean;
}): PracticeCallStatus {
  const { userSpeechActive, isAIThinking, isAISpeaking, isLocalPlaybackActive } = input;
  if (userSpeechActive && !isAISpeaking && !isLocalPlaybackActive && !isAIThinking) return 'your-turn';
  if (isAIThinking && !isAISpeaking && !isLocalPlaybackActive) return 'thinking';
  if (isAISpeaking || isLocalPlaybackActive) return 'speaking';
  return 'listening';
}

/** Simple centered spinner for call end / results loading. */
export function PracticeCenteredLoader({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      <p className="mt-5 text-sn-base font-medium text-[color:var(--t1)]">{label}</p>
    </div>
  );
}
