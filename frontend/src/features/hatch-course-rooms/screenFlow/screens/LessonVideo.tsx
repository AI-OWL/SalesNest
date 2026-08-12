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
      const relative = `${parsed.pathname}${parsed.search}`;
      console.log("[course-video-debug] normalizePlaybackUrl: absolutized HMAC → relative", {
        host: parsed.hostname,
        relative: relative.slice(0, 160),
      });
      return relative;
    }
    return trimmed;
  } catch (err) {
    console.warn("[course-video-debug] normalizePlaybackUrl: URL parse failed", {
      raw: trimmed.slice(0, 160),
      err,
    });
    return trimmed;
  }
}

function isPlayableVideoUrl(raw: string): boolean {
  // Same-origin HMAC playback (API streams S3). No CloudFront.
  if (raw.startsWith(MEDIA_PATH_PREFIX)) return true;
  if (!/^https?:\/\//i.test(raw)) {
    console.warn("[course-video-debug] isPlayableVideoUrl: rejected non-http path", {
      raw: raw.slice(0, 160),
    });
    return false;
  }
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("cloudfront.net")) {
      console.warn("[course-video-debug] isPlayableVideoUrl: rejected CloudFront URL", {
        host,
        path: parsed.pathname.slice(0, 80),
      });
      return false;
    }
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0") {
      const ok =
        typeof window !== "undefined" && window.location.hostname === "localhost";
      if (!ok) {
        console.warn(
          "[course-video-debug] isPlayableVideoUrl: rejected localhost URL in non-local page",
          { host, pageHost: typeof window !== "undefined" ? window.location.hostname : "?" },
        );
      }
      return ok;
    }
    return true;
  } catch (err) {
    console.warn("[course-video-debug] isPlayableVideoUrl: URL parse failed", {
      raw: raw.slice(0, 160),
      err,
    });
    return false;
  }
}

/**
 * Learner watch step for pipeline-rendered module videos.
 * Fills the shell without page scroll; unlocks Continue after ~70% watched.
 * Admins can regenerate when the MP4 is missing or unplayable.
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
  const payloadRaw = (p.videoUrl ?? p.video_url ?? "").toString();
  const rawUrl = normalizePlaybackUrl(payloadRaw);
  const payloadUrl = isPlayableVideoUrl(rawUrl) ? rawUrl : "";
  const storageKey = (p as { storageKey?: string }).storageKey ?? null;
  const jobId = (p as { jobId?: string }).jobId ?? null;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenLabel, setRegenLabel] = useState<string | null>(null);
  const [regenError, setRegenError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  // Format error / missing object → treat as no video (Generate UI), not a broken player.
  const url = payloadUrl && !loadError && !regenBusy ? payloadUrl : "";
  const [unlocked, setUnlocked] = useState(Boolean(preview) || !payloadUrl);
  const buffering = Boolean(url) && !ready;
  const showPlaceholder = !url;

  useEffect(() => {
    console.log("[course-video-debug] LessonVideo resolve", {
      moduleId: moduleId ?? null,
      screenId: screen.id,
      title,
      payloadRaw: payloadRaw.slice(0, 200),
      rawUrl: rawUrl.slice(0, 200),
      playable: Boolean(payloadUrl),
      loadError,
      showPlaceholder: !payloadUrl || Boolean(loadError),
      storageKey,
      jobId,
      host: typeof window !== "undefined" ? window.location.host : "ssr",
    });
  }, [
    moduleId,
    screen.id,
    title,
    payloadRaw,
    rawUrl,
    payloadUrl,
    loadError,
    storageKey,
    jobId,
  ]);

  useEffect(() => {
    completedRef.current = false;
    setLoadError(null);
    setReady(false);
    if (preview || !payloadUrl) {
      setUnlocked(true);
    } else {
      setUnlocked(false);
    }
  }, [preview, payloadUrl]);

  useEffect(() => {
    if (!url || ready) return;
    const id = window.setTimeout(() => setReady(true), READY_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, [url, ready]);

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
    setLoadError(null);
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
        let bestPct = 0;
        let bestLabel = "Rendering…";
        let anyFailed = false;
        let failDetail = "";
        let allQueuedAtZero = true;
        for (const id of [...watchIds]) {
          const job = await getVideoJob(id);
          const pct = job.progress_pct ?? 0;
          if (pct >= bestPct) {
            bestPct = pct;
            if (job.step_label) bestLabel = job.step_label;
          }
          if (COURSE_VIDEO_ACTIVE_STATUSES.has(job.status)) {
            anyActive = true;
            if (job.status !== "queued" || pct > 0) {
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
            watchIds.delete(id);
          }
        }
        if (allQueuedAtZero && Date.now() - startedAt > STUCK_QUEUED_MS) {
          setRegenLabel("Still queued — starting on the API…");
        } else {
          setRegenLabel(`${bestLabel} (${bestPct}%)`);
        }
        if (!anyActive) {
          if (anyFailed) {
            throw new Error(failDetail || "Video generation failed.");
          }
          setRegenLabel("Refreshing lesson…");
          await onVideoGenerated?.();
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

      {showPlaceholder ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t3)]">
            {regenBusy ? (
              <Loader2 className="size-6 animate-spin" aria-hidden />
            ) : (
              <Video className="size-6" aria-hidden />
            )}
          </div>
          <div className="max-w-md space-y-1">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">
              {regenBusy
                ? "Generating lesson video"
                : loadError
                  ? "Video file is missing or unplayable"
                  : "Video file is missing"}
            </p>
            <p className="text-sm leading-relaxed text-[color:var(--t2)]">
              {regenBusy
                ? regenLabel || "Rendering and uploading to storage…"
                : canManage
                  ? "Generate it here — Hatch will render the lesson video, store it in S3, and play it from there."
                  : "Ask an admin to generate this lesson video from Library or this screen."}
            </p>
          </div>
          {canManage && moduleId && !regenBusy ? (
            <button
              type="button"
              onClick={() => void handleRegenerate()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              <RefreshCw className="size-4" aria-hidden />
              {loadError || payloadUrl ? "Regenerate video" : "Generate video"}
            </button>
          ) : null}
          {regenBusy ? (
            <p className="text-sm font-medium text-[color:var(--blue)]" aria-live="polite">
              {regenLabel || "Generating…"}
            </p>
          ) : null}
          {regenError ? (
            <p className="max-w-md text-sm text-red-500" role="alert">
              {regenError}
            </p>
          ) : null}
          {showPlaceholder && !canManage && !regenBusy ? (
            <p className="text-xs text-[color:var(--t3)]">You can continue to the written lesson.</p>
          ) : null}
        </div>
      ) : (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-black">
          {buffering ? (
            <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-white/10">
              <div className="sn-route-loading-progress h-full w-2/5 bg-[color:var(--blue)]" />
            </div>
          ) : null}
          <video
            ref={videoRef}
            className="h-full w-full object-contain"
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
              const el = videoRef.current;
              const err = el?.error;
              console.error("[course-video-debug] <video> onError", {
                moduleId: moduleId ?? null,
                src: (el?.currentSrc || url || "").slice(0, 220),
                code: err?.code ?? null,
                message: err?.message ?? null,
                networkState: el?.networkState,
                readyState: el?.readyState,
              });
              setLoadError(
                err?.message ||
                  `Playback failed (code ${err?.code ?? "?"}). The file may be missing from storage.`,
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
      )}

      {!preview && url && !unlocked ? (
        <p className="shrink-0 text-center text-[12px] text-[color:var(--t3)]">
          Watch at least 70% to unlock Continue.
        </p>
      ) : null}
    </motion.div>
  );
}
