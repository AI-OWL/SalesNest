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

/**
 * Learner watch step for pipeline-rendered module videos.
 * Fills the shell without page scroll; unlocks Continue after ~70% watched.
 */
export function LessonVideo({ screen, onComplete, preview }: LessonVideoProps) {
  const p = screen.payload ?? {};
  const title = p.title ?? "Module video";
  const url = (p.videoUrl ?? p.video_url ?? "").toString().trim();
  const [unlocked, setUnlocked] = useState(Boolean(preview) || !url);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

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
    const el = videoRef.current;
    if (el) el.playbackRate = speed;
  }, [speed, ready, url]);

  useEffect(() => {
    if (!unlocked || completedRef.current) return;
    completedRef.current = true;
    onComplete(true);
  }, [unlocked, onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 pb-2 pt-2 sm:px-6"
    >
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
            Watch
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-xl">
            {title}
          </h2>
          {typeof p.durationSec === "number" && p.durationSec > 0 ? (
            <p className="text-xs text-[color:var(--t3)]">
              ~{Math.max(1, Math.round(p.durationSec / 60))} min
            </p>
          ) : null}
        </div>
        {url ? (
          <label className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1.5 text-xs text-[color:var(--t2)]">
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
          {!ready && !loadError ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center text-sm text-white/70">
              Loading video…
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
              ready && !loadError
                ? "h-full w-full object-contain"
                : "pointer-events-none absolute inset-0 h-full w-full opacity-0"
            }
            src={url}
            controls
            playsInline
            preload="metadata"
            onLoadedData={() => {
              setReady(true);
              if (videoRef.current) videoRef.current.playbackRate = speed;
            }}
            onCanPlay={() => {
              setReady(true);
              if (videoRef.current) videoRef.current.playbackRate = speed;
            }}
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
        <p className="shrink-0 text-center text-[11px] text-[color:var(--t3)]">
          Watch most of the video to unlock Continue.
        </p>
      ) : null}
    </motion.div>
  );
}
