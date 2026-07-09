'use client';

import { Mic } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type AIVoiceVisualState = 'idle' | 'active' | 'thinking';

export interface AIVoiceInputProps {
  /** Controlled visual state for live call / persona surfaces. */
  visualState?: AIVoiceVisualState;
  /** Status line under the visualizer, e.g. "Listening…". */
  statusLabel?: string;
  /** Optional content above the visualizer (avatar, name, etc.). */
  headerSlot?: ReactNode;
  showMicButton?: boolean;
  showTimer?: boolean;
  showStatus?: boolean;
  visualizerBars?: number;
  className?: string;
  onStart?: () => void;
  onStop?: (duration: number) => void;
  demoMode?: boolean;
  demoInterval?: number;
}

export function AIVoiceInput({
  visualState,
  statusLabel,
  headerSlot,
  showMicButton = true,
  showTimer = true,
  showStatus = true,
  visualizerBars = 48,
  className,
  onStart,
  onStop,
  demoMode = false,
  demoInterval = 3000,
}: AIVoiceInputProps) {
  const [submitted, setSubmitted] = useState(false);
  const [time, setTime] = useState(0);
  const [isClient, setIsClient] = useState(false);
  const [isDemo, setIsDemo] = useState(demoMode);
  const [tick, setTick] = useState(0);

  const isControlled = visualState !== undefined;
  const isActive = isControlled
    ? visualState === 'active' || visualState === 'thinking'
    : submitted;
  const isThinking = isControlled ? visualState === 'thinking' : false;

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const id = setInterval(() => setTick((t) => t + 1), 120);
    return () => clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | undefined;

    if (!isControlled && submitted) {
      onStart?.();
      intervalId = setInterval(() => {
        setTime((t) => t + 1);
      }, 1000);
    } else if (!isControlled) {
      onStop?.(time);
      setTime(0);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [submitted, isControlled, onStart, onStop, time]);

  useEffect(() => {
    if (!isDemo || isControlled) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const runAnimation = () => {
      setSubmitted(true);
      timeoutId = setTimeout(() => {
        setSubmitted(false);
        timeoutId = setTimeout(runAnimation, 1000);
      }, demoInterval);
    };

    const initialTimeout = setTimeout(runAnimation, 100);
    return () => {
      clearTimeout(timeoutId);
      clearTimeout(initialTimeout);
    };
  }, [isDemo, demoInterval, isControlled]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleClick = () => {
    if (isControlled) return;
    if (isDemo) {
      setIsDemo(false);
      setSubmitted(false);
    } else {
      setSubmitted((prev) => !prev);
    }
  };

  const barHeight = (index: number) => {
    if (!isActive || !isClient) return 4;
    const wave = Math.sin(tick * 0.35 + index * 0.38) * 10;
    const wave2 = Math.cos(tick * 0.22 + index * 0.29) * 8;
    const base = isThinking ? 10 : 16;
    return Math.max(6, base + wave + wave2);
  };

  const resolvedStatus =
    statusLabel ??
    (isThinking ? 'Thinking…' : isActive ? 'Listening…' : 'Ready');

  return (
    <div className={cn('w-full', className)}>
      <div className="relative mx-auto flex w-full max-w-xl flex-col items-center gap-3">
        {headerSlot}

        {showMicButton ? (
          <button
            className={cn(
              'group flex h-16 w-16 items-center justify-center rounded-xl transition-colors',
              !isActive && 'hover:bg-white/[0.06]',
            )}
            type="button"
            onClick={handleClick}
            aria-label={isActive ? 'Stop recording' : 'Start recording'}
          >
            {isActive ? (
              <div
                className="h-6 w-6 animate-spin cursor-pointer rounded-sm bg-[color:var(--t1)]"
                style={{ animationDuration: '3s' }}
              />
            ) : (
              <Mic className="h-6 w-6 text-[color:var(--t2)]" />
            )}
          </button>
        ) : null}

        {showTimer ? (
          <span
            className={cn(
              'font-mono text-sm tabular-nums transition-opacity duration-300',
              isActive ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
            )}
          >
            {formatTime(time)}
          </span>
        ) : null}

        <div
          className="flex h-10 w-full max-w-[min(100%,18rem)] items-end justify-center gap-0.5 sm:max-w-xs"
          aria-hidden
        >
          {Array.from({ length: visualizerBars }).map((_, i) => (
            <div
              key={i}
              className={cn(
                'w-0.5 rounded-full transition-all duration-300',
                isActive
                  ? cn(
                      'bg-[color:var(--blue)]/55',
                      isThinking ? 'opacity-70' : 'opacity-90',
                    )
                  : 'h-1 bg-[color:var(--line2)]',
              )}
              style={
                isActive
                  ? {
                      height: `${barHeight(i)}px`,
                      animationDelay: `${i * 0.04}s`,
                    }
                  : undefined
              }
            />
          ))}
        </div>

        {showStatus ? (
          <p className="min-h-4 text-xs font-medium text-[color:var(--t2)]">{resolvedStatus}</p>
        ) : null}
      </div>
    </div>
  );
}
