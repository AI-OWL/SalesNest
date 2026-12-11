"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, CircleCheck, Compass, Lightbulb, Target, TrendingUp, UserRound } from "lucide-react";
import { Interactive3DViewer } from "@/features/visual-learning/viewer/Interactive3DViewer";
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
      <Kicker icon={Compass} label="The situation" />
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
  const facts = step.keyFacts ?? [];
  return (
    <div>
      <Kicker icon={BookOpen} label="What you need to know" />
      {step.summary ? (
        <motion.p
          {...reveal(0)}
          className="mb-8 text-[1.25rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]"
        >
          {step.summary}
        </motion.p>
      ) : null}
      {step.visual ? (
        <motion.div {...reveal(1)}>
          <Interactive3DViewer visual={step.visual} className="mb-8" onHotspotView={onHotspotView} onExplore={onExplore} />
        </motion.div>
      ) : null}
      <ol className="relative flex flex-col gap-3">
        {sections.map((sec, i) => (
          <motion.li key={sec.id} {...reveal(i + 1)} className={`${card} flex gap-4 p-5`}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[0.8rem] font-semibold tabular-nums text-[color:var(--blue)]">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              {sec.heading ? (
                <h3 className="mb-1.5 text-[1rem] font-semibold leading-snug text-[color:var(--t1)]">{sec.heading}</h3>
              ) : null}
              <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-[color:var(--t2)]">{sec.body}</p>
            </div>
          </motion.li>
        ))}
      </ol>
      {facts.length > 0 ? (
        <motion.div {...reveal(sections.length + 1)} className="mt-8">
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            Key facts to remember
            <span className="rounded-full bg-[color:var(--s3)] px-1.5 py-0.5 text-[0.7rem] tabular-nums tracking-normal text-[color:var(--t2)]">
              {facts.length}
            </span>
          </p>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {facts.map((f) => (
              <li
                key={f.id}
                className="flex items-start gap-2.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm leading-relaxed text-[color:var(--t1)]"
              >
                <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                <span>{f.fact}</span>
              </li>
            ))}
          </ul>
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
      <Kicker icon={TrendingUp} label="Why it matters" />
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
