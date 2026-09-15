"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { StandardReadMoment, StandardReadPayload } from "../standardReadTypes";
import { renderInlineMarkup, renderStyledBlock } from "../renderInlineMarkup";
import { SayThisNotThat } from "../components/SayThisNotThat";

const fontApp = "var(--font-app)";

export interface StaticReadLessonProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  /** Reserved for admin preview parity with legacy lesson components. */
  variant?: "learner" | "admin";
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
    <header className="mb-11">
      {eyebrow ? (
        <p
          className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
          style={{ fontFamily: fontApp }}
        >
          {eyebrow}
        </p>
      ) : null}

      <h1
        className="text-[1.7rem] font-semibold leading-[1.22] tracking-[-0.022em] text-[color:var(--t1)] sm:text-[2rem]"
        style={{ fontFamily: fontApp }}
      >
        {renderInlineMarkup(title.replace(/^#{1,2}\s+/, ''))}
      </h1>
    </header>
  );
}

function PointMomentBlock({ moment }: { moment: StandardReadMoment }) {
  const label = moment.label?.trim();
  const showLabel =
    !!label && !/^(key\s*point|note|tip|point|body|text)s?:?$/i.test(label);

  return (
    <div className="space-y-3">
      {showLabel ? (
        <p
          className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, {
        className: 'text-[1.0625rem] leading-[1.8] text-[color:var(--t1)] sm:text-[1.125rem]',
        style: { fontFamily: fontApp },
      })}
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
      className={cn(moments.length > 1 ? 'divide-y divide-[color:var(--line2)]' : 'space-y-6')}
    >
      {moments.map((moment, i) => (
        <div
          key={`point-${i}-${moment.text.slice(0, 24)}`}
          className={cn(moments.length > 1 && 'py-8 first:pt-0 last:pb-0')}
        >
          <PointMomentBlock moment={moment} />
        </div>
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
  if (tone === "quote") {
    return (
      <SayThisNotThat
        good={moment.text}
        goodLabel={momentLabel(moment, "Say this")}
      />
    );
  }
  return (
    <SayThisNotThat
      good=""
      bad={moment.text}
      badLabel={momentLabel(moment, "Not this")}
    />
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
    >
      <SayThisNotThat
        good={quote.text}
        bad={avoid.text}
        goodLabel={momentLabel(quote, "Say this")}
        badLabel={momentLabel(avoid, "Not this")}
      />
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
        "flex w-full shrink-0 flex-col items-center px-6 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24",
        variant === "learner" ? "pb-28" : "pb-6",
      )}
    >
      <div className="w-full max-w-[var(--lesson-content-max,640px)]">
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
    </motion.div>
  );
}
