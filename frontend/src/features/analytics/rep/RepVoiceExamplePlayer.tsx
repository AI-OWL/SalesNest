'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  cancelSpeech,
  primeSpeechFromGesture,
  speakUtterance,
} from '@/features/lesson-voice-sandbox/sandboxSpeech';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { cn } from '@/lib/utils';
import type { VoiceDeliveryCoachingExample } from './repVoiceDeliveryCoaching';

type Phrase = { text: string; startMs: number; endMs?: number };

type RepVoiceExamplePlayerProps = {
  example: VoiceDeliveryCoachingExample;
  className?: string;
  variant?: 'default' | 'clip';
  skillId?: string;
};

const BAR_COUNT = 60;

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function waveformBars(seedKey: string): number[] {
  const rand = mulberry32(hashSeed(seedKey));
  return Array.from({ length: BAR_COUNT }, () => 6 + Math.round(rand() * 22));
}

function clipSeconds(text: string, rate: number): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.round((words / (150 * rate)) * 60));
}

function formatClock(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function examplePhrases(example: VoiceDeliveryCoachingExample): Phrase[] | null {
  const extra = example as VoiceDeliveryCoachingExample & { phrases?: Phrase[] };
  if (!Array.isArray(extra.phrases) || extra.phrases.length === 0) return null;
  if (!extra.phrases.every((p) => typeof p.startMs === 'number')) return null;
  return extra.phrases;
}

export function RepVoiceExamplePlayer({
  example,
  className,
  variant = 'default',
  skillId = example.label,
}: RepVoiceExamplePlayerProps) {
  const labelId = useId();
  const [playing, setPlaying] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);
  const spokenText = useMemo(() => humanizeDisplayText(example.text), [example.text]);
  const total = useMemo(() => clipSeconds(spokenText, example.rate), [example.rate, spokenText]);
  const bars = useMemo(() => waveformBars(skillId), [skillId]);
  const phrases = examplePhrases(example);
  const progress = total > 0 ? Math.min(1, elapsed / total) : 0;
  const activePhrase =
    phrases && playing
      ? phrases.findIndex((p, i) => {
          const end = p.endMs ?? phrases[i + 1]?.startMs ?? total * 1000;
          const ms = elapsed * 1000;
          return ms >= p.startMs && ms < end;
        })
      : -1;

  const stopTick = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    startRef.current = null;
  };

  const tick = useCallback(() => {
    if (startRef.current == null) return;
    const next = (performance.now() - startRef.current) / 1000;
    setElapsed(Math.min(total, next));
    if (next < total) rafRef.current = requestAnimationFrame(tick);
  }, [total]);

  useEffect(() => {
    cancelSpeech();
    setPlaying(false);
    setElapsed(0);
    stopTick();
  }, [example.text]);

  useEffect(() => {
    if (typeof window !== 'undefined' && !('speechSynthesis' in window)) {
      setUnsupported(true);
    }
    return () => {
      cancelSpeech();
      stopTick();
    };
  }, []);

  const toggle = useCallback(() => {
    if (unsupported) return;
    if (playing) {
      cancelSpeech();
      stopTick();
      setPlaying(false);
      return;
    }
    primeSpeechFromGesture();
    cancelSpeech();
    setPlaying(true);
    setElapsed(0);
    startRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    const utterance = speakUtterance(spokenText, {
      rate: example.rate,
      pitch: example.pitch,
      onEnd: () => {
        stopTick();
        setElapsed(total);
        setPlaying(false);
      },
      onError: () => {
        stopTick();
        setPlaying(false);
      },
    });
    if (utterance) {
      utterance.onboundary = (ev: SpeechSynthesisEvent) => {
        if (typeof ev.charIndex !== 'number' || spokenText.length === 0) return;
        setElapsed(Math.min(total, (ev.charIndex / spokenText.length) * total));
      };
    }
  }, [example.pitch, example.rate, playing, spokenText, tick, total, unsupported]);

  const waveform = (
    <div className="flex h-7 min-w-0 flex-1 items-end gap-0.5" aria-hidden>
      {bars.map((h, i) => {
        const filled = i / bars.length <= progress;
        return (
          <span
            key={i}
            className="min-w-[2px] flex-1 rounded-sm"
            style={{
              height: `${h}px`,
              background: filled ? 'var(--blue)' : 'var(--line2)',
            }}
          />
        );
      })}
    </div>
  );

  if (variant === 'clip') {
    return (
      <div className={cn(className)}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggle}
            disabled={unsupported}
            aria-label={playing ? 'Pause example' : 'Play example'}
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] transition-colors',
              'hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
          </button>
          {waveform}
          <span className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">
            {formatClock(elapsed)} / {formatClock(total)}
          </span>
        </div>
        <p id={labelId} className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
          {phrases ? (
            phrases.map((p, i) => (
              <span key={`${p.startMs}-${i}`} className={cn(i === activePhrase && 'font-medium text-[color:var(--blue)]')}>
                {p.text}{' '}
              </span>
            ))
          ) : (
            spokenText.replace(/\s*…\s*/g, '  ')
          )}
        </p>
        <p className="mt-2 text-[11px] text-[color:var(--t3)]">
          {unsupported ? 'Voice preview is not available in this browser.' : 'Press play to hear it'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 dark:bg-[color:var(--s2)]/50',
        className,
      )}
    >
      <p id={labelId} className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
        Hear how it should sound
      </p>
      <p className="mt-1 text-[15px] font-medium text-[color:var(--t1)]">{example.label}</p>
      <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">&ldquo;{example.text}&rdquo;</p>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={unsupported}
          aria-label={playing ? 'Pause example' : 'Play example'}
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
        </button>
        {waveform}
      </div>
    </div>
  );
}
