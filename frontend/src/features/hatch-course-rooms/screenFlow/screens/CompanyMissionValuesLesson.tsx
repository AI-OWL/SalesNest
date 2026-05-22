"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { CompanyMissionValuesScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

export interface CompanyMissionValuesLessonProps {
  screen: CompanyMissionValuesScreen;
  onComplete: () => void;
}

export function CompanyMissionValuesLesson({
  screen,
  onComplete,
}: CompanyMissionValuesLessonProps) {
  const p = screen.payload;
  const items = p.learningContentItems ?? [];
  const heading = p.learningContentHeading ?? "Learning Content";

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-1 flex-col items-center px-6 pb-28 pt-8"
    >
      <div className="w-full max-w-5xl">
        <h1
          className="mb-8 text-3xl font-extrabold text-[color:var(--foreground)]"
          style={{ fontFamily: fontApp }}
        >
          {p.title}
        </h1>

        <motion.div
          className="grid gap-8 md:grid-cols-2"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
            <h2 className="mb-4 text-lg font-bold text-[color:var(--foreground)]">{heading}</h2>
            <ul className="list-inside list-disc space-y-2 text-sm text-[color:var(--muted-foreground)]">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {p.adminCustomizationArea ? (
              <p className="mt-6 text-xs font-medium text-red-500/90">
                Admin customization area
              </p>
            ) : null}
          </article>

          <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
            {p.body ? (
              <motion.div className="space-y-4 text-sm leading-relaxed text-[color:var(--foreground)]">
                {p.body.split(/\n\n+/).map((para) => (
                  <p key={para.slice(0, 40)}>{para}</p>
                ))}
              </motion.div>
            ) : (
              <p className="text-sm text-[color:var(--muted-foreground)]">
                Content will appear here after generation from your Company DNA.
              </p>
            )}
            {(p.sections ?? []).map((sec, i) => (
              <section key={`${sec.heading}-${i}`} className="mt-6">
                <h3 className="mb-2 font-semibold">{sec.heading}</h3>
                {sec.body ? <p className="text-sm">{sec.body}</p> : null}
              </section>
            ))}
          </article>
        </motion.div>
      </div>
    </motion.div>
  );
}
