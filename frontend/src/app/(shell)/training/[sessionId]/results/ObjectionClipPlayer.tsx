'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TranscriptMsg {
  speaker: string;
  text: string;
  timestamp: string;
  audio_url?: string | null;
}

function resolveAudioUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const base = process.env.NEXT_PUBLIC_API_URL || '';
  return raw.startsWith('/') ? `${base}${raw}` : `${base}/${raw}`;
}

function pickRecordingUrl(
  messages: TranscriptMsg[],
  clipStartMs: number,
  clipEndMs: number
): string | null {
  if (!messages.length) return null;
  const t0 = new Date(messages[0].timestamp).getTime();
  if (Number.isNaN(t0)) {
    const first = messages.find((m) => m.audio_url);
    return first ? resolveAudioUrl(first.audio_url) : null;
  }
  for (const m of messages) {
    const t = new Date(m.timestamp).getTime() - t0;
    if (Number.isNaN(t)) continue;
    if (t >= clipStartMs - 750 && t <= clipEndMs + 750 && m.audio_url) {
      return resolveAudioUrl(m.audio_url);
    }
  }
  const any = messages.find((m) => m.audio_url);
  return any ? resolveAudioUrl(any.audio_url) : null;
}

interface ObjectionClipPlayerProps {
  transcript: TranscriptMsg[];
  clipStartMs: number;
  clipEndMs: number;
}

export function ObjectionClipPlayer({
  transcript,
  clipStartMs,
  clipEndMs,
}: ObjectionClipPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');

  const src = useMemo(
    () => pickRecordingUrl(transcript, clipStartMs, clipEndMs),
    [transcript, clipStartMs, clipEndMs]
  );

  const startSec = clipStartMs / 1000;
  const endSec = clipEndMs / 1000;

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !src) return;

    const onLoaded = () => {
      try {
        el.currentTime = startSec;
      } catch {
        /* seek may fail on some streams */
      }
    };

    const onTimeUpdate = () => {
      if (el.currentTime >= endSec) {
        el.pause();
        setStatus('paused');
        try {
          el.currentTime = startSec;
        } catch {
          /* ignore */
        }
      }
    };

    const onEnded = () => setStatus('paused');

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('ended', onEnded);
    };
  }, [src, startSec, endSec]);

  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el || !src) return;
    if (status === 'playing') {
      el.pause();
      setStatus('paused');
      return;
    }
    el.play().then(() => setStatus('playing')).catch(() => setStatus('paused'));
  }, [src, status]);

  const stop = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    try {
      el.currentTime = startSec;
    } catch {
      /* ignore */
    }
    setStatus('paused');
  }, [startSec]);

  if (!src) {
    return (
      <p className="text-[11px] text-muted-foreground">
        No per-turn recording URL on this transcript yet — open the full session recording from your training
        provider if clips are stored externally.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="h-8 gap-1.5 text-xs"
        onClick={toggle}
      >
        {status === 'playing' ? (
          <>
            <Square className="h-3.5 w-3.5" /> Pause
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5" /> Play clip
          </>
        )}
      </Button>
      <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={stop}>
        Reset
      </Button>
      <span className="text-[11px] text-muted-foreground">
        {Math.round(clipStartMs / 1000)}s – {Math.round(clipEndMs / 1000)}s
      </span>
    </div>
  );
}
