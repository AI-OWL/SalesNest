"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { CompanyExamplesScreen } from "../screenFlowTypes";
import { SayThisNotThat } from "../components/SayThisNotThat";
import { isMetaCaption, isStiffWhyCaption } from "../sanitizeReadCaptions";

const fontApp = "var(--font-app)";

function coachWhyCaption(items?: string[]): string | null {
  const parts = (items ?? [])
    .map((x) => String(x || "").trim())
    .filter((x) => x && !isMetaCaption(x) && !isStiffWhyCaption(x));
  if (!parts.length) return null;
  // Short tags → one coach line; full sentence → keep as-is.
  const joined = parts.join(", ");
  if (joined.length < 36 && !/[.!?]$/.test(joined)) {
    return null; // Let SayThisNotThat stay clean; tutor speech has its own fallbacks.
  }
  if (isStiffWhyCaption(joined)) return null;
  return joined;
}

export interface CompanyExamplesLessonProps {
  screen: CompanyExamplesScreen;
  onComplete: () => void;
  variant?: "learner" | "admin";
}

function ExamplePair({
  prospectQuestion,
  goodResponse,
  goodWhyItems,
  badResponse,
  badWhyItems,
  topic,
}: {
  prospectQuestion: string;
  goodResponse: string;
  goodWhyItems?: string[];
  badResponse: string;
  badWhyItems?: string[];
  topic?: string;
}) {
  return (
    <div className="space-y-6 border-t border-[color:var(--line2)] pt-10 first:border-t-0 first:pt-0">
      {topic ? (
        <p className="text-sm font-medium text-[color:var(--blue)]">{topic}</p>
      ) : null}
      {prospectQuestion ? (
        <p className="text-[1.05rem] leading-relaxed text-[color:var(--t2)]">
          Prospect: &ldquo;{prospectQuestion}&rdquo;
        </p>
      ) : null}
      <SayThisNotThat
        good={goodResponse}
        bad={badResponse}
        goodLabel="Say this"
        badLabel="Not this"
        goodCaption={coachWhyCaption(goodWhyItems)}
        badCaption={coachWhyCaption(badWhyItems)}
      />
    </div>
  );
}

export function CompanyExamplesLesson({
  screen,
  onComplete,
  variant = "learner",
}: CompanyExamplesLessonProps) {
  const p = screen.payload;

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  const cards = p.cards?.length
    ? p.cards
    : p.goodExample
      ? [
          {
            prospectQuestion: "What does your company do?",
            goodResponse: p.goodExample,
            goodWhyItems: p.goodWhy ? [p.goodWhy] : [],
            badResponse: p.badExample ?? "",
            badWhyItems: p.badWhyItems ?? [],
          },
        ]
      : [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn(
        "flex flex-1 flex-col items-center px-6 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24",
        variant === "learner" ? "pb-28" : "pb-6",
      )}
    >
      <div className="w-full max-w-[var(--lesson-content-max,640px)]" style={{ fontFamily: fontApp }}>
        <h1 className="mb-11 text-[1.7rem] font-semibold leading-[1.22] tracking-[-0.022em] text-[color:var(--t1)] sm:text-[2rem]">
          {p.title}
        </h1>
        {cards.map((card, i) => (
          <ExamplePair key={`${card.prospectQuestion}-${i}`} {...card} />
        ))}
        {variant === "admin" && p.adminCustomizationArea ? (
          <p className="mt-8 text-xs font-medium text-red-500/90">
            Admin customization area — refine examples in the lesson builder.
          </p>
        ) : null}
      </div>
    </motion.div>
  );
}
