'use client'

import { ObjectionDeck } from '@/components/course-player/ObjectionDeck'
import { objectionsForModule } from '@/lib/course/lmsModuleContent'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function ObjectionAccordionLab({ blueprint }: LabProps) {
  const lessons = blueprint.modules.flatMap((mod) => mod.lessons)
  const levels = objectionsForModule(blueprint, 9, lessons, 'Handling Customer Objections')
  return (
    <div className="space-y-3">
      <h3 className="text-sn-lg font-bold text-[color:var(--text-primary)]">Objection practice</h3>
      <ObjectionDeck levels={levels} />
    </div>
  )
}
