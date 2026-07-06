"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { CompanyExamplesScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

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
    <div className="space-y-6 border-t border-[color:var(--line2)] pt-8 first:border-t-0 first:pt-0">
      {topic ? (
        <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--blue)]">
          {topic}
        </p>
      ) : null}
      <p className="text-sm font-medium text-[color:var(--t2)]">
        Prospect: &ldquo;{prospectQuestion}&rdquo;
      </p>
      <motion.div
        className="grid gap-6 md:grid-cols-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
          <h3 className="mb-2 text-lg font-bold text-[color:var(--t1)]">Good Example</h3>
          <p className="mb-3 text-sm text-[color:var(--t1)]">
            <span className="font-medium">Rep: </span>
            {goodResponse}
          </p>
          <p className="mb-1 text-sm font-semibold text-[color:var(--blue)]">Why this works:</p>
          <ul className="list-inside list-disc text-sm text-[color:var(--t2)]">
            {(goodWhyItems ?? []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
          <h3 className="mb-2 text-lg font-bold text-[color:var(--t1)]">Bad Example</h3>
          <p className="mb-3 text-sm text-[color:var(--t2)]">
            <span className="font-medium">Rep: </span>
            {badResponse}
          </p>
          <p className="mb-1 text-sm font-semibold text-red-400">Why this doesn&apos;t work:</p>
          <ul className="list-inside list-disc text-sm text-[color:var(--t2)]">
            {(badWhyItems ?? []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </motion.div>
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
        'flex flex-1 flex-col items-center px-6 pt-8',
        variant === 'learner' ? 'pb-28' : 'pb-6',
      )}
    >
      <div className="w-full max-w-4xl">
        <h1
          className="mb-8 text-3xl font-extrabold text-[color:var(--t1)]"
          style={{ fontFamily: fontApp }}
        >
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
