"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { StandardReadMoment, StandardReadPayload } from "../standardReadTypes";
import { renderInlineMarkup, renderStyledBlock } from "../renderInlineMarkup";
import { TutorChat } from "./TutorChat";

const fontApp = "var(--font-app)";

export interface StaticReadLessonProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  /** Reserved for admin preview parity with legacy lesson components. */
  variant?: "learner" | "admin";
  /**
   * Module + block ids for the in-lesson Tutor (`TutorChat` / `readBlockTutorChat`).
   */
  moduleId?: string;
  blockId?: string;
}

type MomentGroup =
  | { type: "points"; moments: StandardReadMoment[] }
  | { type: "single"; moment: StandardReadMoment }
  | { type: "pair"; quote: StandardReadMoment; avoid: StandardReadMoment };

function momentLabel(moment: StandardReadMoment, fallback: string): string {
  if (moment.label?.trim()) return moment.label.trim();
  return fallback;
}

function findScrollRoot(start: HTMLElement | null): HTMLElement | null {
  let el = start?.parentElement ?? null;
  while (el) {
    if (el.classList.contains("hatch-course-screen-flow")) {
      return el;
    }
    const { overflowY } = getComputedStyle(el);
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function isScrolledToEnd(root: HTMLElement | null): boolean {
  if (!root) return true;
  return root.scrollTop + root.clientHeight >= root.scrollHeight - 72;
}

function groupMoments(moments: StandardReadMoment[]): MomentGroup[] {
  const groups: MomentGroup[] = [];
  let i = 0;
  while (i < moments.length) {
    const cur = moments[i];
    const next = moments[i + 1];
    if (cur.kind === "quote" && next?.kind === "avoid") {
      groups.push({ type: "pair", quote: cur, avoid: next });
      i += 2;
      continue;
    }
    if (cur.kind === "point") {
      const batch: StandardReadMoment[] = [];
      while (i < moments.length && moments[i].kind === "point") {
        batch.push(moments[i]);
        i += 1;
      }
      groups.push({ type: "points", moments: batch });
      continue;
    }
    groups.push({ type: "single", moment: cur });
    i += 1;
  }
  return groups;
}

function ReadLessonHeader({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <header className="mb-8 border-b border-[color:var(--line2)] pb-6">
      {eyebrow ? (
        <p
          className="text-sm font-medium text-[color:var(--t2)]"
          style={{ fontFamily: fontApp }}
        >
          {eyebrow}
        </p>
      ) : null}

      <h1
        className={cn(
          'text-3xl font-extrabold tracking-tight text-[color:var(--t1)] md:text-4xl',
          eyebrow && 'mt-1',
        )}
        style={{ fontFamily: fontApp }}
      >
        {renderInlineMarkup(title.replace(/^#{1,2}\s+/, ''))}
      </h1>

      <motion.div
        aria-hidden
        className="mt-3 h-[3px] w-14 rounded-full bg-[color:var(--blue)]"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.4, delay: 0.08 }}
        style={{ originX: 0 }}
      />
    </header>
  );
}

function PointMomentBlock({ moment }: { moment: StandardReadMoment }) {
  const label = moment.label?.trim();

  return (
    <div className="space-y-2">
      {label ? (
        <p
          className="text-sm font-semibold text-[color:var(--blue)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, { style: { fontFamily: fontApp } })}
      {moment.caption ? (
        <p
          className="text-[13px] leading-relaxed text-[color:var(--t2)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </div>
  );
}

function PointMomentsFlow({ moments }: { moments: StandardReadMoment[] }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      className="space-y-6"
    >
      {moments.map((moment, i) => (
        <PointMomentBlock key={`point-${i}-${moment.text.slice(0, 24)}`} moment={moment} />
      ))}
    </motion.div>
  );
}

function HighlightMomentCard({
  moment,
  tone,
}: {
  moment: StandardReadMoment;
  tone: "quote" | "avoid";
}) {
  const heading = momentLabel(moment, tone === "quote" ? "Say this" : "Not this");
  const isQuote = tone === "quote";

  return (
    <article
      className={cn(
        "h-full rounded-2xl border p-5 sm:p-6",
        "shadow-[0_12px_32px_hsl(var(--foreground)/0.05)]",
        isQuote
          ? "border-[color:var(--bb)] border-l-4 border-l-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))]"
          : "border-[color:var(--ab)] border-l-4 border-l-[color:var(--a)] bg-[color:color-mix(in_oklab,var(--a)_5%,var(--s1))]",
      )}
    >
      <h3
        className="mb-3 text-lg font-bold text-[color:var(--t1)]"
        style={{ fontFamily: fontApp }}
      >
        {heading}
      </h3>
      {renderStyledBlock(moment.text, {
        className: 'text-[15px] leading-[1.65] sm:text-base',
        style: { fontFamily: fontApp },
      })}
      {moment.caption ? (
        <p
          className="mt-3 text-[13px] leading-relaxed text-[color:var(--muted-foreground)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </article>
  );
}

function ExamplePairRow({
  quote,
  avoid,
}: {
  quote: StandardReadMoment;
  avoid: StandardReadMoment;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: { opacity: 1, y: 0 },
      }}
      className="grid gap-6 md:grid-cols-2"
    >
      <HighlightMomentCard moment={quote} tone="quote" />
      <HighlightMomentCard moment={avoid} tone="avoid" />
    </motion.div>
  );
}

function SingleHighlightMoment({ moment }: { moment: StandardReadMoment }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: { opacity: 1, y: 0 },
      }}
    >
      <HighlightMomentCard
        moment={moment}
        tone={moment.kind === "quote" ? "quote" : "avoid"}
      />
    </motion.div>
  );
}

export function StaticReadLesson({
  payload,
  onComplete,
  variant = "learner",
  moduleId,
  blockId,
}: StaticReadLessonProps) {
  const { title, eyebrow, moments } = payload;
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const groups = groupMoments(moments);

  useEffect(() => {
    completedRef.current = false;
  }, [title, moments.length]);

  useEffect(() => {
    const markComplete = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onComplete();
    };

    if (variant === "admin") {
      markComplete();
      return;
    }

    const sentinel = bottomSentinelRef.current;
    if (!sentinel) return;

    const scrollRoot = findScrollRoot(sentinel);

    const markIfScrolledToEnd = () => {
      if (isScrolledToEnd(scrollRoot)) {
        markComplete();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          markComplete();
        }
      },
      {
        root: scrollRoot,
        threshold: 0,
        rootMargin: "0px 0px 80px 0px",
      },
    );

    observer.observe(sentinel);

    const checkFitsWithoutScroll = () => {
      if (!scrollRoot) {
        markComplete();
        return;
      }
      if (scrollRoot.scrollHeight <= scrollRoot.clientHeight + 16) {
        markComplete();
        return;
      }
      markIfScrolledToEnd();
    };

    checkFitsWithoutScroll();
    scrollRoot?.addEventListener("scroll", markIfScrolledToEnd, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(checkFitsWithoutScroll)
        : null;
    if (resizeObserver && scrollRoot) {
      resizeObserver.observe(scrollRoot);
    }

    return () => {
      observer.disconnect();
      scrollRoot?.removeEventListener("scroll", markIfScrolledToEnd);
      resizeObserver?.disconnect();
    };
  }, [onComplete, variant, title, moments.length]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      data-tutor-module-id={moduleId || undefined}
      data-tutor-block-id={blockId || undefined}
      className={cn(
        "flex w-full shrink-0 flex-col items-center px-6 pt-8",
        variant === "learner" ? "pb-28" : "pb-6",
      )}
    >
      <div className="w-full max-w-4xl">
        <ReadLessonHeader eyebrow={eyebrow} title={title} />

        <motion.div
          className="flex flex-col gap-6"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.07 } },
          }}
        >
          {groups.map((group, i) => {
            if (group.type === "pair") {
              return (
                <ExamplePairRow
                  key={`pair-${i}-${group.quote.text.slice(0, 24)}`}
                  quote={group.quote}
                  avoid={group.avoid}
                />
              );
            }

            if (group.type === "points") {
              return (
                <PointMomentsFlow
                  key={`points-${i}-${group.moments[0]?.text.slice(0, 24) ?? i}`}
                  moments={group.moments}
                />
              );
            }

            return (
              <SingleHighlightMoment
                key={`${group.moment.kind}-${i}-${group.moment.text.slice(0, 24)}`}
                moment={group.moment}
              />
            );
          })}
        </motion.div>

        <div ref={bottomSentinelRef} className="h-px w-full" aria-hidden />
      </div>

      {variant === "learner" && moduleId && blockId ? (
        <TutorChat moduleId={moduleId} blockId={blockId} />
      ) : null}
    </motion.div>
  );
}
