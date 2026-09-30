"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { CompanyMissionValuesScreen } from "../screenFlowTypes";
import { cn } from "@/lib/utils";

const fontApp = "var(--font-app)";

export interface CompanyMissionValuesLessonProps {
  screen: CompanyMissionValuesScreen;
  onComplete: () => void;
  variant?: "learner" | "admin";
}

export function CompanyMissionValuesLesson({
  screen,
  onComplete,
  variant = "learner",
}: CompanyMissionValuesLessonProps) {
  const p = screen.payload;
  const items = p.learningContentItems ?? [];
  const sections = p.sections ?? [];
  const heading = p.learningContentHeading ?? "Key points";
  const showSidebar = items.length > 0;
  const showAdminHint = variant === "admin" && p.adminCustomizationArea;

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex w-full flex-1 flex-col items-center px-6 pb-28 pt-8"
    >
      <div className={cn("mx-auto w-full", showSidebar ? "max-w-5xl" : "max-w-3xl")}>
        <h1
          className="mb-8 text-3xl font-extrabold text-[color:var(--t1)]"
          style={{ fontFamily: fontApp }}
        >
          {p.title}
        </h1>

        <motion.div
          className={cn("grid w-full gap-8", showSidebar ? "md:grid-cols-2" : "grid-cols-1")}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {showSidebar ? (
            <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
              <h2 className="mb-4 text-lg font-bold text-[color:var(--t1)]">{heading}</h2>
              <ul className="list-inside list-disc space-y-2 text-sm text-[color:var(--t2)]">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {showAdminHint ? (
                <p className="mt-6 text-xs font-medium text-red-500/90">Admin customization area</p>
              ) : null}
            </article>
          ) : null}

          <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
            {p.body ? (
              <motion.div className="space-y-4 text-sm leading-relaxed text-[color:var(--t2)]">
                {p.body.split(/\n\n+/).map((para) => (
                  <p key={para.slice(0, 40)}>{para}</p>
                ))}
              </motion.div>
            ) : sections.length === 0 ? (
              <p className="text-sm text-[color:var(--t3)]">
                {variant === "admin"
                  ? "Content will appear here after generation from your Company Information."
                  : "Lesson content is being prepared."}
              </p>
            ) : null}

            {sections.map((sec, i) => (
              <section key={`${sec.heading}-${i}`} className={cn(i > 0 || p.body ? "mt-6" : "")}>
                <h3 className="mb-2 font-semibold text-[color:var(--t1)]">{sec.heading}</h3>
                {sec.body ? (
                  <p className="text-sm leading-relaxed text-[color:var(--t2)]">{sec.body}</p>
                ) : null}
                {sec.items?.length ? (
                  <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-[color:var(--t2)]">
                    {sec.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}

            {!showSidebar && showAdminHint ? (
              <p className="mt-6 text-xs font-medium text-red-500/90">Admin customization area</p>
            ) : null}
          </article>
        </motion.div>
      </div>
    </motion.div>
  );
}
