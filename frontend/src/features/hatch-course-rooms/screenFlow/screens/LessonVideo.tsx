"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, RefreshCw, Video } from "lucide-react";
import {
  COURSE_VIDEO_ACTIVE_STATUSES,
  getVideoJob,
  startModuleVideo,
} from "@/features/hatch-course/api/courseVideoApi";
import { useAuthStore } from "@/store/authStore";
import type { LessonVideoScreen } from "../screenFlowTypes";

export interface LessonVideoProps {
  screen: LessonVideoScreen;
  onComplete: (passed?: boolean) => void;
  preview?: boolean;
  moduleId?: string;
  courseId?: string | null;
  /** Reload module screens after a new video is attached. */
  onVideoGenerated?: () => void | Promise<void>;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
/** Don't leave the video buffering bar forever if metadata events are flaky. */
const READY_FALLBACK_MS = 8_000;
const POLL_MS = 3_000;
const POLL_MAX_MS = 15 * 60_000;
const STUCK_QUEUED_MS = 90_000;

const MEDIA_PATH_PREFIX = "/api/hatch/course-video/media/";

/** Prefer root-relative media paths so local Next rewrite / prod ALB can serve them. */
function normalizePlaybackUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith(MEDIA_PATH_PREFIX)) return trimmed;
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.startsWith(MEDIA_PATH_PREFIX)) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

function isPlayableVideoUrl(raw: string): boolean {
  // Same-origin HMAC playback (API 302 → S3). No CloudFront.
  if (raw.startsWith(MEDIA_PATH_PREFIX)) return true;
  if (!/^https?:\/\//i.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("cloudfront.net")) return false;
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
 * Admins can regenerate when the MP4 is missing.
 */
export function LessonVideo({
  screen,
  onComplete,
  preview,
  moduleId,
  courseId: _courseId,
  onVideoGenerated,
}: LessonVideoProps) {
  const canManage = useAuthStore((s) => s.role !== "salesrep");
  const p = screen.payload ?? {};
  const title = p.title ?? "Module video";
  const rawUrl = normalizePlaybackUrl((p.videoUrl ?? p.video_url ?? "").toString());
  const url = isPlayableVideoUrl(rawUrl) ? rawUrl : "";
  const [unlocked, setUnlocked] = useState(Boolean(preview) || !url);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenLabel, setRegenLabel] = useState<string | null>(null);
  const [regenError, setRegenError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  const buffering = Boolean(url) && !ready && !loadError;
  const showMissing = !url;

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

  const handleRegenerate = useCallback(async () => {
    const mid = moduleId?.trim();
    if (!mid || regenBusy) return;
    setRegenBusy(true);
    setRegenError(null);
    setRegenLabel("Queuing video…");
    const startedAt = Date.now();
    try {
      const started = await startModuleVideo(mid, true);
      const watchIds = new Set<string>(
        (started.jobs?.length ? started.jobs : [started]).map((j) => j.id),
      );
      if (watchIds.size === 0) {
        throw new Error("No video jobs were started.");
      }

      const deadline = Date.now() + POLL_MAX_MS;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        let anyActive = false;
        let lastPct = 0;
        let lastLabel = "Rendering…";
        let anyFailed = false;
        let failDetail = "";
        let allQueuedAtZero = true;
        for (const id of [...watchIds]) {
          const job = await getVideoJob(id);
          lastPct = Math.max(lastPct, job.progress_pct ?? 0);
          if (job.step_label) lastLabel = job.step_label;
          if (COURSE_VIDEO_ACTIVE_STATUSES.has(job.status)) {
            anyActive = true;
            if (job.status !== "queued" || (job.progress_pct ?? 0) > 0) {
              allQueuedAtZero = false;
            }
          } else if (job.status === "failed") {
            anyFailed = true;
            failDetail = (job.error_detail || "Video job failed.").split("\n")[0].slice(0, 240);
            watchIds.delete(id);
          } else if (job.status === "succeeded") {
            watchIds.delete(id);
            allQueuedAtZero = false;
          } else {
            // Unknown terminal-ish status — stop watching.
            watchIds.delete(id);
          }
        }
        if (allQueuedAtZero && Date.now() - startedAt > STUCK_QUEUED_MS) {
          setRegenLabel("Still queued — starting on the API…");
        } else {
          setRegenLabel(`${lastLabel} (${lastPct}%)`);
        }
        if (!anyActive) {
          if (anyFailed) {
            throw new Error(failDetail || "Video generation failed.");
          }
          setRegenLabel("Refreshing lesson…");
          await onVideoGenerated?.();
          // Fallback if parent didn't remount with a new URL
          window.location.reload();
          return;
        }
      }
      throw new Error(
        "Video is still rendering. Keep this tab open a bit longer, or refresh in a few minutes.",
      );
    } catch (e) {
      setRegenError(e instanceof Error ? e.message : "Could not generate video.");
      setRegenLabel(null);
    } finally {
      setRegenBusy(false);
    }
  }, [moduleId, onVideoGenerated, regenBusy]);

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
              {canManage && moduleId ? (
                <button
                  type="button"
                  onClick={() => void handleRegenerate()}
                  disabled={regenBusy}
                  className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {regenBusy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="size-4" aria-hidden />
                  )}
                  {regenBusy ? regenLabel || "Generating…" : "Regenerate video"}
                </button>
              ) : null}
              {regenError ? (
                <p className="max-w-md text-xs text-red-300" role="alert">
                  {regenError}
                </p>
              ) : null}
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
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t3)]">
            <Video className="size-6" aria-hidden />
          </div>
          <div className="max-w-md space-y-1">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">Video file is missing</p>
            <p className="text-sm leading-relaxed text-[color:var(--t2)]">
              {canManage
                ? "Generate it here — Hatch will render the lesson video and attach it when ready."
                : "Ask an admin to generate this lesson video from Library or this screen."}
            </p>
          </div>
          {canManage && moduleId ? (
            <button
              type="button"
              onClick={() => void handleRegenerate()}
              disabled={regenBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {regenBusy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-4" aria-hidden />
              )}
              {regenBusy ? regenLabel || "Generating…" : "Generate video"}
            </button>
          ) : null}
          {regenError ? (
            <p className="max-w-md text-sm text-red-500" role="alert">
              {regenError}
            </p>
          ) : null}
          {showMissing && !canManage ? (
            <p className="text-xs text-[color:var(--t3)]">You can continue to the written lesson.</p>
          ) : null}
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
