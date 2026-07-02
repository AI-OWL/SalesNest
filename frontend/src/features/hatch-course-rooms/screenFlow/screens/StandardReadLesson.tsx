"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { StandardReadPayload } from "../standardReadTypes";

const fontApp = "var(--font-app)";

export interface StandardReadLessonProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  /** Reserved for admin preview parity with legacy lesson components. */
  variant?: "learner" | "admin";
}

export function StandardReadLesson({
  payload,
  onComplete,
}: StandardReadLessonProps) {
  const { title, eyebrow, moments } = payload;

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-1 flex-col items-center px-6 pb-28 pt-8"
    >
      <div className="w-full max-w-2xl">
        {eyebrow ? (
          <p
            className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
            style={{ fontFamily: fontApp }}
          >
            {eyebrow}
          </p>
        ) : null}

        <header className="mb-10">
          <h1
            className="text-[clamp(1.625rem,4vw,2rem)] font-medium leading-snug tracking-tight text-[color:var(--t1)]"
            style={{ fontFamily: fontApp }}
          >
            {title}
          </h1>
        </header>

        <div className="flex flex-col gap-12">
          {moments.map((moment, i) => (
            <motion.div
              key={`${moment.kind}-${i}-${moment.text.slice(0, 24)}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
            >
              {moment.label ? (
                <p
                  className="mb-2 text-[13px] leading-snug text-[color:var(--t3)]"
                  style={{ fontFamily: fontApp }}
                >
                  {moment.label}
                </p>
              ) : null}

              {moment.kind === "point" ? (
                <p
                  className="text-[15px] leading-[1.65] text-[color:var(--t2)]"
                  style={{ fontFamily: fontApp }}
                >
                  {moment.text}
                </p>
              ) : null}

              {moment.kind === "quote" ? (
                <p
                  className="text-[clamp(1.25rem,3.5vw,1.375rem)] font-semibold leading-[1.45] text-[color:var(--t1)]"
                  style={{ fontFamily: fontApp }}
                >
                  {moment.text}
                </p>
              ) : null}

              {moment.kind === "avoid" ? (
                <p
                  className="text-[16px] leading-[1.55] text-[color:var(--t3)]"
                  style={{ fontFamily: fontApp }}
                >
                  {moment.text}
                </p>
              ) : null}

              {moment.caption ? (
                <p
                  className="mt-2 text-[13px] leading-snug text-[color:var(--t3)]"
                  style={{ fontFamily: fontApp }}
                >
                  {moment.caption}
                </p>
              ) : null}
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
