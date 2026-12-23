"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, Compass, Lightbulb, Target, TrendingUp, UserRound } from "lucide-react";
import { Interactive3DViewer } from "@/features/visual-learning/viewer/Interactive3DViewer";
import { ProductExplorer } from "@/features/visual-learning/viewer/ProductExplorer";
import type {
  LessonContextStep,
  LessonCoreKnowledgeStep,
  LessonWhyStep,
} from "../../screenFlowTypes";

const EASE = [0.22, 1, 0.36, 1] as const;

function useReveal() {
  const reduce = useReducedMotion();
  return (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.32, ease: EASE, delay: 0.05 + i * 0.06 },
        };
}

function IconChip({ icon: Icon }: { icon: typeof BookOpen }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--bt)] text-[color:var(--blue)]">
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </span>
  );
}

function Kicker({ icon, label }: { icon: typeof BookOpen; label: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <IconChip icon={icon} />
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">{label}</p>
    </div>
  );
}

const card =
  "rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

export function ContextStepView({ step, fallbackTitle }: { step: LessonContextStep; fallbackTitle: string }) {
  const reveal = useReveal();
  return (
    <div>
      <Kicker icon={Compass} label="Understand" />
      <motion.h2
        {...reveal(0)}
        className="mb-5 text-[1.5rem] font-semibold leading-tight tracking-tight text-[color:var(--t1)]"
      >
        {step.title || fallbackTitle}
      </motion.h2>
      <motion.div {...reveal(1)} className={`${card} overflow-hidden`}>
        {step.role ? (
          <div className="flex items-center gap-2.5 border-b border-[color:var(--line2)] px-5 py-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--s3)] text-[color:var(--t2)]">
              <UserRound className="h-4 w-4" aria-hidden />
            </span>
            <p className="text-sm text-[color:var(--t2)]">
              You are <span className="font-medium text-[color:var(--t1)]">{step.role}</span>
            </p>
          </div>
        ) : null}
        <p className="px-5 py-4 text-[1rem] leading-relaxed text-[color:var(--t1)]">{step.scenario}</p>
        {step.stakes ? (
          <div className="flex items-start gap-2.5 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--a)]" aria-hidden />
            <p className="text-sm leading-relaxed text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">What&apos;s at stake: </span>
              {step.stakes}
            </p>
          </div>
        ) : null}
      </motion.div>
      {step.question ? (
        <motion.div
          {...reveal(2)}
          className="mt-5 flex items-start gap-3 rounded-2xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-5 py-4"
        >
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
              Think about it
            </p>
            <p className="text-[0.98rem] font-medium leading-relaxed text-[color:var(--t1)]">{step.question}</p>
          </div>
        </motion.div>
      ) : null}
    </div>
  );
}

export function CoreKnowledgeStepView({
  step,
  onHotspotView,
  onExplore,
}: {
  step: LessonCoreKnowledgeStep;
  onHotspotView: (hotspotId: string) => void;
  onExplore: () => void;
}) {
  const reveal = useReveal();
  const sections = step.sections ?? [];
  const [conceptIdx, setConceptIdx] = useState(0);
  const concept = sections[Math.min(conceptIdx, Math.max(sections.length - 1, 0))];
  return (
    <div>
      <Kicker icon={BookOpen} label="Explore" />
      {step.visual?.cards?.length ? (
        <motion.div {...reveal(0)}>
          <ProductExplorer
            visual={step.visual}
            className="mb-8"
            onExplore={onExplore}
            connectNote={step.summary}
          />
        </motion.div>
      ) : (
        <>
          {step.summary ? (
            <motion.p
              {...reveal(0)}
              className="mb-6 text-[1.25rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]"
            >
              {step.summary}
            </motion.p>
          ) : null}
          {step.visual ? (
            <motion.div {...reveal(1)}>
              <Interactive3DViewer visual={step.visual} className="mb-8" onHotspotView={onHotspotView} onExplore={onExplore} />
            </motion.div>
          ) : null}
        </>
      )}
      {concept ? (
        <motion.div {...reveal(1)} className={`${card} p-5`}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            Concept {conceptIdx + 1} of {sections.length}
          </p>
          {concept.heading ? (
            <h3 className="mb-2 text-[1.05rem] font-semibold leading-snug text-[color:var(--t1)]">{concept.heading}</h3>
          ) : null}
          <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-[color:var(--t2)]">{concept.body}</p>
          {sections.length > 1 ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setConceptIdx((i) => Math.max(0, i - 1))}
                disabled={conceptIdx === 0}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setConceptIdx((i) => Math.min(sections.length - 1, i + 1))}
                disabled={conceptIdx >= sections.length - 1}
                className="rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[color:var(--blue-h)] disabled:opacity-40"
              >
                Next concept
              </button>
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </div>
  );
}

export function WhyItMattersStepView({ step }: { step: LessonWhyStep }) {
  const reveal = useReveal();
  const [lead, ...rest] = sentences(step.body ?? "");
  return (
    <div>
      <Kicker icon={TrendingUp} label="Apply" />
      <motion.p
        {...reveal(0)}
        className="mb-6 text-[1.35rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]"
      >
        {lead}
      </motion.p>
      {rest.length > 0 ? (
        <motion.ul {...reveal(1)} className={`${card} divide-y divide-[color:var(--line2)]`}>
          {rest.map((s) => (
            <li key={s} className="flex items-start gap-3 px-5 py-3.5 text-[0.95rem] leading-relaxed text-[color:var(--t2)]">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--g)]" aria-hidden />
              {s}
            </li>
          ))}
        </motion.ul>
      ) : null}
    </div>
  );
}
