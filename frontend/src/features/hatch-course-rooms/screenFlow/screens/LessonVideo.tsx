"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { LessonVideoScreen } from "../screenFlowTypes";

export interface LessonVideoProps {
  screen: LessonVideoScreen;
  onComplete: (passed?: boolean) => void;
  preview?: boolean;
}

/**
 * Learner watch step for pipeline-rendered module videos.
 * Continue unlocks after ~70% watched (or immediately in admin preview).
 */
export function LessonVideo({ screen, onComplete, preview }: LessonVideoProps) {
  const p = screen.payload ?? {};
  const title = p.title ?? "Module video";
  const url = (p.videoUrl ?? "").trim();
  const [unlocked, setUnlocked] = useState(Boolean(preview) || !url);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (preview || !url) setUnlocked(true);
  }, [preview, url]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-1 flex-col gap-5 px-4 py-6 sm:px-8"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
          Watch
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[color:var(--t1)]">
          {title}
        </h2>
        {typeof p.durationSec === "number" && p.durationSec > 0 ? (
          <p className="mt-1 text-sm text-[color:var(--t3)]">
            ~{Math.round(p.durationSec / 60)} min
          </p>
        ) : null}
      </div>

      {url ? (
        <div className="overflow-hidden rounded-xl border border-[color:var(--line2)] bg-black">
          <video
            ref={videoRef}
            className="aspect-video w-full"
            src={url}
            controls
            playsInline
            onTimeUpdate={() => {
              const el = videoRef.current;
              if (!el || !el.duration || unlocked) return;
              if (el.currentTime / el.duration >= 0.7) setUnlocked(true);
            }}
            onEnded={() => setUnlocked(true)}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-10 text-center text-sm text-[color:var(--t3)]">
          Video is still rendering. Check back in a minute, or ask an admin to regenerate.
        </div>
      )}

      <div className="mt-auto flex justify-end pt-2">
        <button
          type="button"
          disabled={!unlocked && !preview}
          onClick={() => onComplete(true)}
          className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          Continue
        </button>
      </div>
    </motion.div>
  );
}
