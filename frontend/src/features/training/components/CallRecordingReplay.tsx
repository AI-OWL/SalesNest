'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Square,
} from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { cn } from '@/lib/utils';
import {
  useCallRecordingReplay,
  type ReplayLine,
  type ReplayMoment,
} from '@/features/training/hooks/useCallRecordingReplay';

const WAVE_BARS = 120;
const RATES = [1, 1.25, 1.5, 0.75] as const;

const TONE = {
  missed: {
    label: 'Missed',
    dot: 'bg-[color:var(--r)]',
    chip: 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)]',
    band: 'bg-[color:color-mix(in_oklab,var(--r)_12%,transparent)]',
  },
  coaching: {
    label: 'Rework',
    dot: 'bg-amber-500',
    chip: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    band: 'bg-amber-500/10',
  },
  handled: {
    label: 'Handled',
    dot: 'bg-[color:var(--blue)]',
    chip: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]',
    band: 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]',
  },
} as const;

function toneFor(m: ReplayMoment) {
  if (m.status === 'handled') return TONE.handled;
  return m.kind === 'coaching' ? TONE.coaching : TONE.missed;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function extensionFor(contentType: string | null | undefined): string {
  if (!contentType) return 'webm';
  if (contentType.includes('mp4')) return 'm4a';
  if (contentType.includes('ogg')) return 'ogg';
  if (contentType.includes('mpeg')) return 'mp3';
  if (contentType.includes('wav')) return 'wav';
  return 'webm';
}

/** Real loudness bars from the decoded call audio; flat bars if decoding is unsupported. */
function useWaveform(audioUrl: string | null): number[] | null {
  const [peaks, setPeaks] = useState<number[] | null>(null);
  useEffect(() => {
    setPeaks(null);
    if (!audioUrl || typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
    let cancelled = false;
    const ctx = new AudioContext();
    void (async () => {
      try {
        const buf = await (await fetch(audioUrl)).arrayBuffer();
        const audio = await ctx.decodeAudioData(buf);
        const data = audio.getChannelData(0);
        const step = Math.max(1, Math.floor(data.length / WAVE_BARS));
        const out: number[] = [];
        for (let i = 0; i < WAVE_BARS; i++) {
          let sum = 0;
          const from = i * step;
          const to = Math.min(data.length, from + step);
          for (let j = from; j < to; j += 16) sum += data[j]! * data[j]!;
          out.push(Math.sqrt(sum / Math.max(1, (to - from) / 16)));
        }
        const max = Math.max(...out, 0.0001);
        if (!cancelled) setPeaks(out.map((v) => Math.max(0.06, Math.min(1, v / max))));
      } catch {
        if (!cancelled) setPeaks(null);
      } finally {
        void ctx.close().catch(() => undefined);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);
  return peaks;
}

type ClipState = { momentId: string; startMs: number; endMs: number } | null;

export type CallRecordingReplayProps = {
  sessionId: string;
  personaName?: string;
  /** Changes (e.g. when scores land) trigger a refetch of moments. */
  refreshKey?: unknown;
  /** Render nothing when the call has no recording and none is uploading. */
  hideWhenMissing?: boolean;
  /** Tighter layout for the history side panel. */
  compact?: boolean;
  className?: string;
};

export function CallRecordingReplay({
  sessionId,
  personaName = 'Buyer',
  refreshKey,
  hideWhenMissing = false,
  compact = false,
  className,
}: CallRecordingReplayProps) {
  const { payload, loading, error, uploadStatus, audioUrl, audioError, retryAudio } =
    useCallRecordingReplay(sessionId, refreshKey);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [elementDurationMs, setElementDurationMs] = useState<number | null>(null);
  const [rateIndex, setRateIndex] = useState(0);
  const [clip, setClip] = useState<ClipState>(null);
  const [filter, setFilter] = useState<'missed' | 'all' | null>(null);
  const clipRef = useRef<ClipState>(null);
  clipRef.current = clip;

  const peaks = useWaveform(audioUrl);
  const moments = useMemo(() => payload?.moments ?? [], [payload?.moments]);
  const timeline = useMemo(() => payload?.timeline ?? [], [payload?.timeline]);
  const missedCount = moments.filter((m) => m.status === 'missed').length;
  const activeFilter = filter ?? (missedCount > 0 ? 'missed' : 'all');
  const visibleMoments =
    activeFilter === 'missed' ? moments.filter((m) => m.status === 'missed') : moments;

  const durationMs =
    elementDurationMs ??
    payload?.recording?.duration_ms ??
    (timeline.length ? timeline[timeline.length - 1]!.end_ms : 0);

  const stopTicking = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const tick = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    const ms = el.currentTime * 1000;
    setCurrentMs(ms);
    const c = clipRef.current;
    if (c && ms >= c.endMs) {
      el.pause();
      setClip(null);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onPlay = () => {
      setPlaying(true);
      stopTicking();
      rafRef.current = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      stopTicking();
      setCurrentMs(el.currentTime * 1000);
    };
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setElementDurationMs(el.duration * 1000);
        return;
      }
      // MediaRecorder WebM has no duration header; seeking to the end makes the browser compute it.
      const restore = () => {
        el.removeEventListener('timeupdate', restore);
        if (Number.isFinite(el.duration) && el.duration > 0) setElementDurationMs(el.duration * 1000);
        el.currentTime = 0;
      };
      el.addEventListener('timeupdate', restore);
      el.currentTime = 1e7;
    };
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onPause);
    el.addEventListener('loadedmetadata', onMeta);
    return () => {
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onPause);
      el.removeEventListener('loadedmetadata', onMeta);
      stopTicking();
    };
  }, [audioUrl, tick, stopTicking]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = RATES[rateIndex]!;
  }, [rateIndex, audioUrl]);

  const seek = useCallback((ms: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, ms / 1000);
    setCurrentMs(Math.max(0, ms));
  }, []);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      setClip(null);
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, []);

  const playRange = useCallback(
    (momentId: string, startMs: number, endMs: number) => {
      const el = audioRef.current;
      if (!el) return;
      if (clipRef.current?.momentId === momentId && !el.paused) {
        el.pause();
        setClip(null);
        return;
      }
      setClip({ momentId, startMs, endMs });
      seek(startMs);
      void el.play().catch(() => undefined);
    },
    [seek],
  );

  const currentLine: ReplayLine | null = useMemo(() => {
    if (!timeline.length) return null;
    let found: ReplayLine | null = null;
    for (const line of timeline) {
      if (line.start_ms <= currentMs + 150) found = line;
      else break;
    }
    return found;
  }, [timeline, currentMs]);

  const pendingUpload = uploadStatus === 'recording' || uploadStatus === 'uploading';
  const missing = payload?.status !== 'ready';

  const scrolledRef = useRef(false);
  useEffect(() => {
    if (compact || missing || scrolledRef.current) return;
    if (typeof window === 'undefined' || window.location.hash !== '#recording') return;
    scrolledRef.current = true;
    document.getElementById('recording')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [compact, missing]);

  if (hideWhenMissing && !loading && missing && !pendingUpload && uploadStatus !== 'failed') {
    return null;
  }
  if (hideWhenMissing && loading && !pendingUpload) return null;

  const shell = compact
    ? cn('flex flex-col gap-6', className)
    : cn(
        ENTERPRISE_SURFACE_STATIC,
        'overflow-hidden border-t-[3px] border-t-[color:color-mix(in_oklab,var(--blue)_50%,var(--line2))]',
        className,
      );
  const sectionBg = compact ? '' : 'bg-[color:var(--s1)]';

  const headerPad = compact ? 'px-4 py-4' : 'px-5 py-4 sm:px-6';

  const header = (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', headerPad)}>
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]"
        >
          <Headphones className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Call recording</h2>
          <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t3)]">
            Listen back with {personaName || 'the buyer'} and jump to key moments
          </p>
        </div>
      </div>
      {!missing && audioUrl ? (
        <a
          href={audioUrl}
          download={`practice-call-${sessionId}.${extensionFor(payload?.recording?.content_type)}`}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-3 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))]"
        >
          <Download className="size-3.5" aria-hidden />
          Download audio
        </a>
      ) : null}
    </div>
  );

  if (missing) {
    return (
      <section id="recording" className={shell} aria-label="Call recording">
        {compact ? null : header}
        <div
          className={cn(
            'flex items-center gap-3',
            sectionBg,
            compact ? 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-5' : 'px-5 pb-6 sm:px-6',
          )}
        >
          {pendingUpload || loading ? (
            <>
              <Loader2 className="size-4 shrink-0 animate-spin text-[color:var(--blue)]" aria-hidden />
              <p className="text-sn-sm text-[color:var(--t2)]">
                {loading && !pendingUpload ? 'Loading recording…' : 'Saving your call recording…'}
              </p>
            </>
          ) : uploadStatus === 'failed' ? (
            <>
              <AlertCircle className="size-4 shrink-0 text-[color:var(--r)]" aria-hidden />
              <p className="text-sn-sm text-[color:var(--t2)]">
                The recording didn&apos;t upload. Your transcript and coaching are still saved.
              </p>
            </>
          ) : (
            <p className="text-sn-sm text-[color:var(--t2)]">
              {error ?? 'No recording for this call. Practice calls are recorded from now on.'}
            </p>
          )}
        </div>
      </section>
    );
  }

  const progressPct = durationMs > 0 ? Math.min(100, (currentMs / durationMs) * 100) : 0;
  const bars = peaks ?? Array.from({ length: WAVE_BARS }, () => 0.35);

  return (
    <section id="recording" className={shell} aria-label="Call recording">
      {compact ? null : header}

      {audioUrl ? <audio ref={audioRef} src={audioUrl} preload="auto" className="hidden" /> : null}

      {/* Player */}
      <div className={cn(sectionBg, compact ? '' : 'px-5 pb-5 sm:px-6')}>
        <div
          className={cn(
            'rounded-xl p-4 sm:p-5',
            compact
              ? 'border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
              : 'bg-[color:color-mix(in_oklab,var(--s2)_50%,var(--s1))]',
          )}
        >
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!audioUrl}
            aria-label={playing ? 'Pause full call' : 'Play full call'}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-[0_6px_18px_-6px_color-mix(in_oklab,var(--blue)_70%,transparent)] transition-transform hover:scale-[1.04] active:scale-95 disabled:opacity-40"
          >
            {!audioUrl && !audioError ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : playing ? (
              <Pause className="size-[18px]" fill="currentColor" aria-hidden />
            ) : (
              <Play className="ml-0.5 size-[18px]" fill="currentColor" aria-hidden />
            )}
          </button>

          <div className="min-w-0 flex-1">
            {/* Waveform + objection bands */}
            <div className="relative h-14 select-none rounded-lg bg-[color:var(--s1)] px-1 py-2">
              {moments.map((m) =>
                durationMs > 0 ? (
                  <div
                    key={`band-${m.id}`}
                    className={cn('absolute inset-y-0 rounded-[3px]', toneFor(m).band)}
                    style={{
                      left: `${(m.start_ms / durationMs) * 100}%`,
                      width: `${Math.max(0.6, ((m.end_ms - m.start_ms) / durationMs) * 100)}%`,
                    }}
                    aria-hidden
                  />
                ) : null,
              )}
              <div className="absolute inset-0 flex items-center gap-[2px]" aria-hidden>
                {bars.map((h, i) => {
                  const played = ((i + 0.5) / bars.length) * 100 <= progressPct;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'min-w-0 flex-1 rounded-full transition-colors duration-150',
                        played ? 'bg-[color:var(--blue)]' : 'bg-[color:color-mix(in_oklab,var(--t3)_35%,transparent)]',
                      )}
                      style={{ height: `${Math.round(h * 100)}%` }}
                    />
                  );
                })}
              </div>
              <div
                className="pointer-events-none absolute inset-y-[-3px] w-[2px] rounded-full bg-[color:var(--t1)]"
                style={{ left: `calc(${progressPct}% - 1px)` }}
                aria-hidden
              />
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.round(durationMs))}
                step={100}
                value={Math.round(Math.min(currentMs, durationMs))}
                onChange={(e) => {
                  setClip(null);
                  seek(Number(e.target.value));
                }}
                disabled={!audioUrl}
                aria-label="Seek recording"
                aria-valuetext={`${clock(currentMs)} of ${clock(durationMs)}`}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              />
            </div>

            {/* Moment markers */}
            <div className="relative mt-1.5 h-3">
              {moments.map((m) =>
                durationMs > 0 ? (
                  <button
                    key={`dot-${m.id}`}
                    type="button"
                    onClick={() => playRange(m.id, m.start_ms, m.end_ms)}
                    title={`${toneFor(m).label} · ${clock(m.start_ms)} · ${m.title}`}
                    aria-label={`Play ${toneFor(m).label.toLowerCase()} moment at ${clock(m.start_ms)}`}
                    className={cn(
                      'absolute top-0 size-2.5 -translate-x-1/2 rounded-full ring-2 ring-[color:var(--s1)] transition-transform hover:scale-150',
                      toneFor(m).dot,
                    )}
                    style={{ left: `${(m.start_ms / durationMs) * 100}%` }}
                  />
                ) : null,
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => seek(currentMs - 10_000)}
              disabled={!audioUrl}
              aria-label="Back 10 seconds"
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RotateCcw className="size-3.5" aria-hidden /> 10
            </button>
            <button
              type="button"
              onClick={() => seek(Math.min(durationMs, currentMs + 10_000))}
              disabled={!audioUrl}
              aria-label="Forward 10 seconds"
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              10 <RotateCw className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setRateIndex((i) => (i + 1) % RATES.length)}
              aria-label="Playback speed"
              className="inline-flex h-8 min-w-[3rem] items-center justify-center rounded-lg border border-[color:var(--line2)] px-2 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
            >
              {RATES[rateIndex]}×
            </button>
            {compact && audioUrl ? (
              <a
                href={audioUrl}
                download={`practice-call-${sessionId}.${extensionFor(payload?.recording?.content_type)}`}
                aria-label="Download audio"
                title="Download audio"
                className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                <Download className="size-3.5" aria-hidden />
              </a>
            ) : null}
          </div>
          <span className="text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
            {clock(currentMs)} / {clock(durationMs)}
          </span>
        </div>

        {/* Live caption */}
        <div
          className="mt-4 min-h-[3rem] rounded-xl bg-[color:var(--s1)] px-3.5 py-3 ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--line2)_80%,transparent)]"
          aria-live="polite"
        >
          {currentLine && (playing || currentMs > 0) ? (
            <p className="line-clamp-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              <span
                className={cn(
                  'mr-1.5 font-semibold',
                  currentLine.speaker === 'user' ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
                )}
              >
                {currentLine.speaker === 'user' ? 'You' : personaName}
              </span>
              {humanizeDisplayText(currentLine.text)}
            </p>
          ) : (
            <p className="text-sn-sm text-[color:var(--t3)]">
              {audioError ? (
                <>
                  {audioError}{' '}
                  <button type="button" onClick={retryAudio} className="font-medium text-[color:var(--blue)] hover:underline">
                    Retry
                  </button>
                </>
              ) : (
                'Press play for the full call, or open a moment below.'
              )}
            </p>
          )}
        </div>
        </div>
      </div>

      {/* Moments */}
      <div className={cn(sectionBg, compact ? '' : 'px-5 pb-6 sm:px-6')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className={cn('font-semibold text-[color:var(--t1)]', compact ? 'text-sn-sm' : 'text-sn-base')}>
              {compact ? 'Key moments' : 'Moments on the recording'}
            </h3>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
              {moments.length
                ? `${missedCount} to work on, ${moments.length - missedCount} handled well`
                : payload?.scored
                  ? 'No objections to replay on this call.'
                  : 'Lining up objections with the audio…'}
            </p>
          </div>
          {moments.length > 0 && missedCount > 0 && missedCount < moments.length ? (
            <div className="flex rounded-full bg-[color:var(--s2)] p-0.5" role="tablist" aria-label="Filter moments">
              {(['missed', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    'h-7 rounded-md px-2.5 text-sn-xs font-semibold transition-colors',
                    activeFilter === f
                      ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                      : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {f === 'missed' ? `To work on (${missedCount})` : `All (${moments.length})`}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {!moments.length && !payload?.scored ? (
          <div className="mt-4 flex items-center gap-2 text-sn-sm text-[color:var(--t3)]">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Waiting for scoring to finish
          </div>
        ) : null}

        <ul
          className={cn(
            'mt-4 space-y-3',
            !compact && moments.length > 2 && 'sn-scrollbar-none max-h-[min(28rem,50vh)] overflow-y-auto pr-1',
          )}
        >
          {visibleMoments.map((m) => {
            const tone = toneFor(m);
            const isActive = clip?.momentId === m.id;
            const isRepActive = clip?.momentId === `${m.id}-rep`;
            const clipPct =
              isActive && playing
                ? Math.min(100, Math.max(0, ((currentMs - m.start_ms) / Math.max(1, m.end_ms - m.start_ms)) * 100))
                : 0;
            return (
              <li
                key={m.id}
                className={cn(
                  'relative overflow-hidden rounded-xl transition-colors',
                  compact ? 'border border-[color:var(--line2)] bg-[color:var(--s1)]' : 'bg-[color:var(--s2)]/50',
                  isActive || isRepActive
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] shadow-[0_2px_12px_-8px_rgba(0,0,0,0.25)]'
                    : '',
                )}
              >
                {isActive ? (
                  <div
                    className="absolute inset-x-0 top-0 h-0.5 bg-[color:var(--blue)] transition-[width] duration-100"
                    style={{ width: `${clipPct}%` }}
                    aria-hidden
                  />
                ) : null}
                <div className={cn(compact ? 'p-3.5' : 'p-4')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold', tone.chip)}>
                      {m.status === 'handled' ? (
                        <CheckCircle2 className="size-3" aria-hidden />
                      ) : (
                        <AlertCircle className="size-3" aria-hidden />
                      )}
                      {tone.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setClip(null);
                        seek(m.start_ms);
                      }}
                      className="text-sn-xs font-medium tabular-nums text-[color:var(--t3)] hover:text-[color:var(--blue)]"
                    >
                      {clock(m.start_ms)}
                    </button>
                    <p className="min-w-0 flex-1 truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                      {humanizeDisplayText(m.title)}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2">
                    {m.buyer_line ? (
                      <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        <span className="mr-1.5 font-semibold text-[color:var(--t1)]">{personaName}</span>
                        &ldquo;{humanizeDisplayText(m.buyer_line)}&rdquo;
                      </p>
                    ) : null}
                    {m.rep_line ? (
                      <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        <span className="mr-1.5 font-semibold text-[color:var(--blue)]">You</span>
                        &ldquo;{humanizeDisplayText(m.rep_line)}&rdquo;
                      </p>
                    ) : null}
                    {m.why && m.status !== 'handled' ? (
                      <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        <span className="mr-1.5 font-semibold text-[color:var(--t1)]">Why it missed</span>
                        {humanizeDisplayText(m.why)}
                      </p>
                    ) : null}
                  </div>

                  {m.better_line && m.status !== 'handled' ? (
                    <div
                      className="mt-3 rounded-lg border-l-2 border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s1))] px-3.5 py-2.5"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                        Say this instead
                      </p>
                      <p className="mt-1.5 text-sn-sm font-medium leading-relaxed text-[color:var(--t1)]">
                        &ldquo;{humanizeDisplayText(m.better_line)}&rdquo;
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => playRange(m.id, m.start_ms, m.end_ms)}
                      disabled={!audioUrl}
                      className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sn-xs font-semibold transition-colors disabled:opacity-40',
                        isActive && playing
                          ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                          : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
                      )}
                    >
                      {isActive && playing ? (
                        <>
                          <Square className="size-3" fill="currentColor" aria-hidden /> Stop
                        </>
                      ) : (
                        <>
                          <Play className="size-3" fill="currentColor" aria-hidden /> Play moment
                        </>
                      )}
                    </button>
                    {m.rep_start_ms != null && m.buyer_line ? (
                      <button
                        type="button"
                        onClick={() => playRange(`${m.id}-rep`, m.rep_start_ms!, m.end_ms)}
                        disabled={!audioUrl}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--s3)]/80 px-3 text-sn-xs font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-40"
                      >
                        {isRepActive && playing ? (
                          <>
                            <Square className="size-3" fill="currentColor" aria-hidden /> Stop
                          </>
                        ) : (
                          <>
                            <Headphones className="size-3.5" aria-hidden /> Just my answer
                          </>
                        )}
                      </button>
                    ) : null}
                    <span className="text-sn-xs tabular-nums text-[color:var(--t3)]">
                      {Math.max(1, Math.round((m.end_ms - m.start_ms) / 1000))}s
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {payload?.approximate_timing && moments.length ? (
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
            Clip times are estimated for this call, so a moment may start a second or two early or late.
          </p>
        ) : null}
      </div>
    </section>
  );
}
