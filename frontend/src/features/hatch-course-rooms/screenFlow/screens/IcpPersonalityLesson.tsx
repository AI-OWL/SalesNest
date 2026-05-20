"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { IcpPersonalityScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

export interface IcpPersonalityLessonProps {
  screen: IcpPersonalityScreen;
  onComplete: () => void;
}

function BulletList({ items, label }: { items: string[]; label: string }) {
  if (!items.length) return null;
  return (
    <motion.div className="mb-5">
      <p className="mb-2 text-sm font-semibold text-[color:var(--blue)]">{label}</p>
      <ul className="list-inside list-disc space-y-1 text-sm text-[color:var(--muted-foreground)]">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </motion.div>
  );
}

export function IcpPersonalityLesson({ screen, onComplete }: IcpPersonalityLessonProps) {
  const p = screen.payload;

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
          <p className="text-sm font-medium text-[color:var(--muted-foreground)]">
            {p.lessonLabel ?? "Lesson 4"}
          </p>
          <h1
            className="mt-1 text-3xl font-extrabold tracking-tight text-[color:var(--foreground)] md:text-4xl"
            style={{ fontFamily: fontApp }}
          >
            {p.ordinalLabel ? `${p.ordinalLabel} ${p.title}` : p.title}
          </h1>
          <motion.div
            aria-hidden
            className="mt-3 h-[3px] w-14 bg-[color:var(--blue)]"
            layoutId="icp-personality-accent"
          />
        </header>

        <motion.div
          className="grid gap-8 md:grid-cols-2"
          initial="hidden"
          animate="visible"
          variants={{
            visible: { transition: { staggerChildren: 0.06 } },
          }}
        >
          <motion.article
            variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
            className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-6"
          >
            <BulletList items={p.traits ?? []} label="Traits" />
            <BulletList items={p.oftenPrioritizes ?? []} label="Often Prioritizes" />
          </motion.article>

          <motion.article
            variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
            className="flex flex-col justify-start"
          >
            <BulletList items={p.whatThisSoundsLike ?? []} label="What This Sounds Like" />
            <BulletList items={p.communicationTips ?? []} label="Communication Tips" />
          </motion.article>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
