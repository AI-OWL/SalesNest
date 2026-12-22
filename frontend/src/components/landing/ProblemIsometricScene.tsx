'use client'

import type { LucideIcon } from 'lucide-react'
import { ProblemCartoon, type ProblemScene } from '@/components/ui/problemCartoon'

export interface ProblemIsometricSceneProps {
  icon: LucideIcon
  scene: ProblemScene
  metric: string
}

/** Illustration panel for the landing Problem section: full-bleed scene plus its metric chip. */
export function ProblemIsometricScene({ icon: Icon, scene, metric }: ProblemIsometricSceneProps) {
  return (
    <div className="relative h-full w-full select-none p-2 sm:p-3">
      <ProblemCartoon scene={scene} />
      <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-[0.75rem] font-semibold tabular-nums tracking-tight text-[color:var(--t1)] shadow-sm">
        <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
        {metric}
      </span>
    </div>
  )
}
