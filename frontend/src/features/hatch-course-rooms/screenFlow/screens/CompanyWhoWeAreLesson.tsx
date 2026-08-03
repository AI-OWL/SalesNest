"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { CompanyWhoWeAreScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

export interface CompanyWhoWeAreLessonProps {
  screen: CompanyWhoWeAreScreen;
  onComplete: () => void;
  variant?: "learner" | "admin";
}

export function CompanyWhoWeAreLesson({
  screen,
  onComplete,
  variant = "learner",
}: CompanyWhoWeAreLessonProps) {
  const { title, columns, adminCustomizationArea } = screen.payload;

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-1 flex-col items-center px-6 pb-28 pt-8"
    >
      <motion.div className="w-full max-w-6xl">
        <header className="mb-8 border-b border-[color:var(--line2)] pb-6">
          <h1
            className="text-3xl font-extrabold tracking-tight text-[color:var(--foreground)] md:text-4xl"
            style={{ fontFamily: fontApp }}
          >
            {title}
          </h1>
          <motion.div
            aria-hidden
            className="mt-3 h-[3px] w-14 bg-[color:var(--blue)]"
            layoutId="company-lesson-accent"
          />
        </header>

        <motion.div
          className="grid gap-6 md:grid-cols-3"
          initial="hidden"
          animate="visible"
          variants={{
            visible: { transition: { staggerChildren: 0.08 } },
          }}
        >
          {(columns ?? []).map((col, i) => (
            <motion.article
              key={`${col.heading}-${i}`}
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: { opacity: 1, y: 0 },
              }}
              className="flex flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 shadow-[0_12px_32px_hsl(var(--foreground)/0.06)]"
            >
              <h2
                className="mb-4 text-lg font-bold text-[color:var(--foreground)]"
                style={{ fontFamily: fontApp }}
              >
                {col.heading}
              </h2>
              {col.introduceLabel && col.introduceItems?.length ? (
                <motion.div className="mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <p className="mb-2 text-sm font-semibold text-[color:var(--blue)]">
                    {col.introduceLabel}
                  </p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-[color:var(--muted-foreground)]">
                    {col.introduceItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </motion.div>
              ) : null}
              {col.explainLabel && col.explainItems?.length ? (
                <div className="mb-4">
                  <p className="mb-2 text-sm font-semibold text-[color:var(--blue)]">
                    {col.explainLabel}
                  </p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-[color:var(--muted-foreground)]">
                    {col.explainItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {col.focusLabel && col.focusItems?.length ? (
                <motion.div className="mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <p className="mb-2 text-sm font-semibold text-[color:var(--blue)]">
                    {col.focusLabel}
                  </p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-[color:var(--muted-foreground)]">
                    {col.focusItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </motion.div>
              ) : null}
              {col.body ? (
                <p className="mt-auto text-sm leading-relaxed text-[color:var(--foreground)]">
                  {col.body}
                </p>
              ) : null}
              {variant === "admin" && (adminCustomizationArea || col.adminCustomizationArea) ? (
                <p className="mt-4 text-xs font-medium text-red-500/90">
                  Admin customization area , edit in the lesson builder after generation.
                </p>
              ) : null}
            </motion.article>
          ))}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
