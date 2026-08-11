"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { LessonVideoScreen } from "../screenFlowTypes";

export interface LessonVideoProps {
  screen: LessonVideoScreen;
  onComplete: (passed?: boolean) => void;
  preview?: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
/** Don't leave the video buffering bar forever if metadata events are flaky. */
const READY_FALLBACK_MS = 8_000;

function isPlayableVideoUrl(raw: string): boolean {
  if (!/^https?:\/\//i.test(raw)) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0") {
      return typeof window !== "undefined" && window.location.hostname === "localhost";
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Learner watch step for pipeline-rendered module videos.
 * Fills the shell without page scroll; unlocks Continue after ~70% watched.
 */
export function LessonVideo({ screen, onComplete, preview }: LessonVideoProps) {
  const p = screen.payload ?? {};
  const title = p.title ?? "Module video";
  const rawUrl = (p.videoUrl ?? p.video_url ?? "").toString().trim();
  const url = isPlayableVideoUrl(rawUrl) ? rawUrl : "";
  const [unlocked, setUnlocked] = useState(Boolean(preview) || !url);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  const buffering = Boolean(url) && !ready && !loadError;

  useEffect(() => {
    completedRef.current = false;
    setLoadError(null);
    setReady(false);
    if (preview || !url) {
      setUnlocked(true);
    } else {
      setUnlocked(false);
    }
  }, [preview, url]);

  useEffect(() => {
    if (!url || ready || loadError) return;
    const id = window.setTimeout(() => setReady(true), READY_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, [url, ready, loadError]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) el.playbackRate = speed;
  }, [speed, ready, url]);

  useEffect(() => {
    if (!unlocked || completedRef.current) return;
    completedRef.current = true;
    onComplete(true);
  }, [unlocked, onComplete]);

  const markReady = () => {
    setReady(true);
    if (videoRef.current) videoRef.current.playbackRate = speed;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 pb-2 pt-2 sm:px-6"
    >
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">
            Step 1 · Watch
          </p>
          <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-xl">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-[color:var(--t3)]">
            {typeof p.durationSec === "number" && p.durationSec > 0
              ? `About ${Math.max(1, Math.round(p.durationSec / 60))} min · then continue to the written lesson`
              : "Then continue to the written lesson"}
          </p>
        </div>
        {url ? (
          <label className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-xs text-[color:var(--t2)]">
            <span className="hidden text-[color:var(--t3)] sm:inline">Speed</span>
            <select
              aria-label="Playback speed"
              value={String(speed)}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="cursor-pointer bg-transparent font-semibold text-[color:var(--t1)] outline-none"
            >
              {SPEED_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 1 ? "1×" : `${s}×`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {url ? (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-black">
          {buffering ? (
            <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-white/10">
              <div className="sn-route-loading-progress h-full w-2/5 bg-[color:var(--blue)]" />
            </div>
          ) : null}
          {loadError ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-white/80">
              <p>Could not play this video.</p>
              <p className="max-w-md text-xs text-white/50">{loadError}</p>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="text-[color:var(--blue)] underline"
              >
                Open video file
              </a>
            </div>
          ) : null}
          <video
            ref={videoRef}
            className={
              loadError
                ? "pointer-events-none absolute inset-0 h-full w-full opacity-0"
                : "h-full w-full object-contain"
            }
            src={url}
            controls
            playsInline
            preload="auto"
            onLoadedMetadata={markReady}
            onLoadedData={markReady}
            onCanPlay={markReady}
            onPlaying={markReady}
            onRateChange={() => {
              const el = videoRef.current;
              if (el && el.playbackRate !== speed) setSpeed(el.playbackRate);
            }}
            onError={() => {
              const err = videoRef.current?.error;
              setLoadError(
                err?.message ||
                  `Playback failed (code ${err?.code ?? "?"}). Check that the API is serving ${url}`,
              );
              setUnlocked(true);
            }}
            onTimeUpdate={() => {
              const el = videoRef.current;
              if (!el || !el.duration || unlocked) return;
              if (el.currentTime / el.duration >= 0.7) setUnlocked(true);
            }}
            onEnded={() => setUnlocked(true)}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-center text-sm text-[color:var(--t3)]">
          Video is still rendering. Check back in a minute, or ask an admin to regenerate.
        </div>
      )}

      {!preview && url && !unlocked ? (
        <p className="shrink-0 text-center text-[12px] text-[color:var(--t3)]">
          Watch at least 70% to unlock Continue.
        </p>
      ) : null}
    </motion.div>
  );
}
