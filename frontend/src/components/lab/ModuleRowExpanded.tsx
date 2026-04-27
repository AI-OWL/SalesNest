'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import type { LabModule, SkillCategory } from '@/lib/types/lab';

const SKILL_LABEL: Record<SkillCategory, string> = {
  objections: 'Objections',
  discovery: 'Discovery',
  pitch_flow: 'Pitch flow',
  closing: 'Closing',
  technical: 'Technical',
  competitor: 'Competitor',
};

export function ModuleRowExpandedPanel({ module }: { module: LabModule }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={{ duration: reduce ? 0.01 : 0.2, ease: 'easeOut' }}
      className="grid gap-4 px-4 py-4 sm:grid-cols-3 sm:px-[18px]"
    >
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Skills targeted</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {module.skillCategories.map((s) => (
            <li
              key={s}
              className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground"
            >
              {SKILL_LABEL[s]}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Build</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {module.sectionCount} sections · {module.estimatedMins} min estimated · {module.completionPct}% complete
        </p>
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Last sessions</p>
        {module.recentSessionScores && module.recentSessionScores.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm">
            {module.recentSessionScores.map((r) => (
              <li key={r.repName} className="flex justify-between gap-2 text-foreground">
                <span className="truncate">{r.repName}</span>
                <span className="shrink-0 font-semibold tabular-nums text-[var(--signal)]">{r.score}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">No sessions yet</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Button asChild size="sm" variant="secondary" className="min-h-11 w-full sm:min-h-9">
          <Link href={`/hatch/admin/course/modules/${module.id}`}>Edit</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="min-h-11 w-full sm:min-h-9">
          <Link href={`/hatch/admin/preview/${module.id}`}>Preview</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="min-h-11 w-full sm:min-h-9">
          <Link href="/sessions">View all sessions →</Link>
        </Button>
      </div>
    </motion.div>
  );
}
