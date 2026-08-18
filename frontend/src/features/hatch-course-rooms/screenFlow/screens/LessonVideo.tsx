"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { RefreshCw, Video } from "lucide-react";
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
  /** Only the admin editor / library lesson page — never learner or review-as-learner. */
  allowRegenerate?: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
/** Don't leave the video buffering bar forever if metadata events are flaky. */
const READY_FALLBACK_MS = 8_000;
const POLL_MS = 2_000;
const POLL_MAX_MS = 15 * 60_000;
const STUCK_QUEUED_MS = 45_000;

const PIPELINE_STEPS = [
  { key: "queued", label: "Queued" },
  { key: "scripting", label: "Script" },
  { key: "narrating", label: "Voice" },
  { key: "captioning", label: "Captions" },
  { key: "composing", label: "Layout" },
  { key: "rendering", label: "Render" },
  { key: "uploading", label: "Upload" },
] as const;

function pipelineStepIndex(status: string): number {
  const i = PIPELINE_STEPS.findIndex((s) => s.key === status);
  return i >= 0 ? i : 0;
}

function overallJobProgress(
  jobs: { status: string; progress_pct?: number | null }[],
): number {
  if (jobs.length === 0) return 0;
  const sum = jobs.reduce((acc, job) => {
    if (job.status === "succeeded") return acc + 100;
    if (!COURSE_VIDEO_ACTIVE_STATUSES.has(job.status)) return acc;
    return acc + Math.max(0, Math.min(99, job.progress_pct ?? 0));
  }, 0);
  return Math.round(sum / jobs.length);
}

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
  allowRegenerate = false,
}: LessonVideoProps) {
  const canManage = useAuthStore((s) => s.role !== "salesrep");
  const showRegenerate = Boolean(allowRegenerate && canManage && moduleId);
  const p = screen.payload ?? {};
  const title = p.title ?? "Module video";
  const payloadRaw = (p.videoUrl ?? p.video_url ?? "").toString();
  const rawUrl = normalizePlaybackUrl(payloadRaw);
  const payloadUrl = isPlayableVideoUrl(rawUrl) ? rawUrl : "";
  const storageKey = (p as { storageKey?: string }).storageKey ?? null;
  const jobId = (p as { jobId?: string }).jobId ?? null;
  const sourceBlockId = (p.sourceBlockId || p.source_block_id || "").toString().trim() || null;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenPct, setRegenPct] = useState(0);
  const [regenLabel, setRegenLabel] = useState<string | null>(null);
  const [regenStatus, setRegenStatus] = useState<string>("queued");
  const [regenJobIndex, setRegenJobIndex] = useState(1);
  const [regenJobTotal, setRegenJobTotal] = useState(1);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [playerKey, setPlayerKey] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  // Hide the previous file while a new one is rendering.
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
    setReady(false);
    setRegenPct(4);
    setRegenStatus("queued");
    setRegenLabel("Starting a new render…");
    setRegenJobIndex(1);
    setRegenJobTotal(1);
    const startedAt = Date.now();
    let floorPct = 4;
    try {
      const started = await startModuleVideo(mid, {
        force: true,
        sourceBlockId,
        blockId: screen.id,
      });
      const listed = started.jobs?.length ? started.jobs : [started];
      const activeStart = listed.filter((j) => COURSE_VIDEO_ACTIVE_STATUSES.has(j.status));
      const watchList = activeStart.length > 0 ? activeStart : listed;
      const watchIds = watchList.map((j) => j.id);
      if (watchIds.length === 0) {
        throw new Error("No video jobs were started.");
      }
      setRegenJobTotal(watchIds.length);
      const latest = new Map(watchList.map((j) => [j.id, j]));

      const applySnapshot = () => {
        const jobs = watchIds.map((id) => latest.get(id)).filter(Boolean) as typeof watchList;
        const overall = overallJobProgress(jobs);
        floorPct = Math.max(floorPct, overall);
        setRegenPct(Math.min(99, floorPct));
        const active = jobs.filter((j) => COURSE_VIDEO_ACTIVE_STATUSES.has(j.status));
        const done = jobs.filter((j) => j.status === "succeeded").length;
        setRegenJobIndex(Math.min(watchIds.length, Math.max(1, done + (active.length ? 1 : 0))));
        const lead = [...active].sort((a, b) => (b.progress_pct ?? 0) - (a.progress_pct ?? 0))[0];
        if (lead) {
          setRegenStatus(lead.status);
          setRegenLabel(lead.step_label || PIPELINE_STEPS[pipelineStepIndex(lead.status)]?.label || lead.status);
        }
        return { jobs, active, anyFailed: jobs.some((j) => j.status === "failed") };
      };

      applySnapshot();

      const deadline = Date.now() + POLL_MAX_MS;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        for (const id of watchIds) {
          latest.set(id, await getVideoJob(id));
        }
        const { jobs, active, anyFailed } = applySnapshot();
        const allQueuedAtZero = active.every(
          (j) => j.status === "queued" && (j.progress_pct ?? 0) === 0,
        );
        if (allQueuedAtZero && Date.now() - startedAt > STUCK_QUEUED_MS) {
          setRegenLabel("Waiting for the render worker to pick this up…");
        }
        if (active.length === 0) {
          if (anyFailed) {
            const fail = jobs.find((j) => j.status === "failed");
            throw new Error(
              fail?.error_detail?.split("\n")[0]?.slice(0, 240) || "Video generation failed",
            );
          }
          setRegenPct(100);
          setRegenStatus("uploading");
          setRegenLabel("Loading the new video…");
          await onVideoGenerated?.();
          setPlayerKey((k) => k + 1);
          setRegenBusy(false);
          setRegenLabel(null);
          return;
        }
      }
      throw new Error(
        "Video is still rendering. Keep this tab open a bit longer, or refresh in a few minutes.",
      );
    } catch (e) {
      setRegenError(e instanceof Error ? e.message : "Could not generate video.");
      setRegenLabel(null);
      setRegenBusy(false);
    }
  }, [moduleId, onVideoGenerated, regenBusy, sourceBlockId, screen.id]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pb-4 pt-4 sm:px-6 sm:pt-5"
    >
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
            Lesson video
          </p>
          <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-white sm:text-xl">
            {title}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showRegenerate && !regenBusy ? (
            <button
              type="button"
              onClick={() => void handleRegenerate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/8 px-3.5 text-[12px] font-semibold text-white/90 ring-1 ring-white/12 transition-colors hover:bg-white/14"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              {payloadUrl && !loadError ? "Regenerate" : "Generate"}
            </button>
          ) : null}
          {url ? (
            <label className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1.5 text-xs text-white/70 ring-1 ring-white/12">
              <span className="hidden text-white/40 sm:inline">Speed</span>
              <select
                aria-label="Playback speed"
                value={String(speed)}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="cursor-pointer bg-transparent font-semibold text-white outline-none"
              >
                {SPEED_OPTIONS.map((s) => (
                  <option key={s} value={s} className="bg-[#111113] text-white">
                    {s === 1 ? "1×" : `${s}×`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </div>

      {regenError && !regenBusy ? (
        <p className="shrink-0 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300" role="alert">
          {regenError}
        </p>
      ) : null}

      {regenBusy ? (
        <div
          className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-xl bg-black px-6 py-10 text-center"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-80"
            style={{
              background:
                "radial-gradient(ellipse 70% 55% at 50% 40%, rgba(59,130,246,0.18), transparent 70%)",
            }}
            aria-hidden
          />
          <div className="relative z-[1] flex w-full max-w-md flex-col items-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
              {regenJobTotal > 1
                ? `Video ${regenJobIndex} of ${regenJobTotal}`
                : "Building a new video"}
            </p>
            <p className="mt-3 text-[56px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-white">
              {regenPct}
              <span className="text-[28px] font-medium text-white/45">%</span>
            </p>
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700 ease-out"
                style={{ width: `${regenPct}%` }}
              />
            </div>
            <p className="mt-4 text-[15px] font-medium text-white/90">
              {regenLabel || "Preparing…"}
            </p>
            <ol className="mt-7 flex w-full flex-wrap items-center justify-center gap-x-1 gap-y-2">
              {PIPELINE_STEPS.filter((s) => s.key !== "queued").map((step, i, arr) => {
                const current = pipelineStepIndex(regenStatus);
                const stepIdx = pipelineStepIndex(step.key);
                const done = current > stepIdx || regenPct >= 100;
                const active = current === stepIdx && regenPct < 100;
                return (
                  <li key={step.key} className="flex items-center gap-1">
                    <span
                      className={
                        done
                          ? "text-[11px] font-semibold text-[color:var(--blue)]"
                          : active
                            ? "text-[11px] font-semibold text-white"
                            : "text-[11px] font-medium text-white/30"
                      }
                    >
                      {step.label}
                    </span>
                    {i < arr.length - 1 ? (
                      <span className="mx-0.5 text-white/20" aria-hidden>
                        ·
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : showPlaceholder ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-white/12 bg-black/40 px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-white/8 text-white/40">
            <Video className="size-6" aria-hidden />
          </div>
          <div className="max-w-md space-y-1">
            <p className="text-[15px] font-semibold text-white">
              {loadError ? "Video file is missing or unplayable" : "No video yet"}
            </p>
            <p className="text-sm leading-relaxed text-white/55">
              {showRegenerate
                ? "Generate a new lesson video from this module’s content."
                : "This lesson video is not ready yet. Continue to the written lesson."}
            </p>
          </div>
          {!showRegenerate ? (
            <p className="text-xs text-white/35">You can continue to the written lesson.</p>
          ) : null}
        </div>
      ) : (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-black">
          {buffering ? (
            <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-white/10">
              <div className="sn-route-loading-progress h-full w-2/5 bg-[color:var(--blue)]" />
            </div>
          ) : null}
          <video
            key={`${url}-${playerKey}`}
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
        <p className="shrink-0 text-center text-[12px] text-white/40">
          Watch at least 70% to unlock Continue.
        </p>
      ) : null}
    </motion.div>
  );
}
