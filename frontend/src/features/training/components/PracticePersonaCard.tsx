'use client';

import { Mic } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  listening: 'Listening…',
  speaking: 'Speaking…',
  thinking: 'Thinking…',
  'your-turn': 'Your turn',
};

type LiveProps = {
  variant: 'live';
  name: string;
  status: PracticeCallStatus;
  frustrationLevel: number;
  active?: boolean;
  thinking?: boolean;
};

type SummaryProps = {
  variant: 'summary';
  name: string;
  subtitle?: string;
  meta?: string;
  scenarioTitle?: string;
};

export type PracticePersonaCardProps = LiveProps | SummaryProps;

export function PracticePersonaCard(props: PracticePersonaCardProps) {
  if (props.variant === 'summary') {
    const { name, subtitle, meta, scenarioTitle } = props;
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4">
        <Avatar className="h-14 w-14 shrink-0 border border-[color:var(--line2)]">
          <AvatarFallback className="bg-[color:var(--blue)] text-base font-semibold text-white">
            {getInitials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold text-[color:var(--t1)]">{name}</p>
          {subtitle ? (
            <p className="mt-0.5 truncate text-[13px] text-[color:var(--t2)]">{subtitle}</p>
          ) : null}
          {meta ? (
            <p className="mt-1 truncate text-[12px] text-[color:var(--t3)]">{meta}</p>
          ) : null}
          {scenarioTitle ? (
            <p className="mt-1 truncate text-[12px] text-[color:var(--t3)]">{scenarioTitle}</p>
          ) : null}
        </div>
      </div>
    );
  }

  const { name, status, frustrationLevel, active, thinking } = props;
  const lv = Math.min(Math.max(frustrationLevel, 0), 5);
  const moodLabel = FRUSTRATION_LABELS[lv];
  const moodColor = FRUSTRATION_COLORS[lv];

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

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[13px]">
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
