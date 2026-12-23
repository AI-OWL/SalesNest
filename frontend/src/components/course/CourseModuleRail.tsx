'use client'

import Link from 'next/link'
import { Check, ChevronDown } from 'lucide-react'
import type { CourseBlueprint } from '@/types/course-blueprint'
import { shortModuleTitle } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'

type LessonProgress = { lessonId: string; status: string; needsRetry: boolean }

export function CourseModuleRail({
  blueprint,
  currentModuleId,
  currentLessonId,
  lessonHrefs,
  progress,
  open,
  onToggle,
  backHref,
}: {
  blueprint: CourseBlueprint
  currentModuleId?: string
  currentLessonId?: string
  lessonHrefs?: Record<string, string>
  progress: Record<string, LessonProgress>
  open: Record<string, boolean>
  onToggle: (moduleId: string, expanded: boolean) => void
  backHref: string
}) {
  const lessonCount = blueprint.modules.reduce((sum, mod) => sum + mod.lessons.length, 0)

  return (
    <aside className="hidden w-[272px] shrink-0 flex-col border-r border-[color:var(--line2)] bg-[color:var(--s1)] lg:flex">
      <div className="border-b border-[color:var(--line2)] px-4 py-4">
        <Link
          href={backHref}
          className="text-sn-xs font-medium text-[color:var(--t3)] hover:text-[color:var(--t2)]"
        >
          Back to curriculum
        </Link>
        <p className="mt-3 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
          Course
        </p>
        <p className="mt-1 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">
          {blueprint.vehicleQuery}
        </p>
        <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
          {blueprint.modules.length} modules · {lessonCount} lessons
        </p>
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3" aria-label="Course modules">
        {blueprint.modules.map((mod, index) => {
          const expanded = open[mod.id] ?? mod.id === currentModuleId
          const title = shortModuleTitle(mod.title, blueprint.vehicleQuery)
          return (
            <div key={mod.id}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => onToggle(mod.id, expanded)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[10px] px-2 py-2 text-left hover:bg-[color:var(--s3)]',
                  mod.id === currentModuleId ? 'bg-[color:var(--s3)]' : '',
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[color:var(--s4)] text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                  {title}
                </span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-[color:var(--t3)] transition-transform',
                    expanded ? 'rotate-0' : '-rotate-90',
                  )}
                />
              </button>
              {expanded ? (
                <div className="mb-1 ml-4 border-l border-[color:var(--line2)] pl-2">
                  {mod.lessons.map((item) => {
                    const active = item.id === currentLessonId
                    const done = progress[item.id]?.status === 'complete'
                    const retry = progress[item.id]?.needsRetry
                    return (
                      <Link
                        key={item.id}
                        href={lessonHrefs?.[item.id] || '#'}
                        className={cn(
                          'mt-0.5 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sn-xs hover:bg-[color:var(--s3)]',
                          active
                            ? 'bg-[color:var(--bt)] font-semibold text-[color:var(--blue)]'
                            : 'text-[color:var(--t2)]',
                        )}
                      >
                        <span className="min-w-0 truncate">{item.title}</span>
                        {retry ? (
                          <span className="shrink-0 text-[color:var(--a)]">Retry</span>
                        ) : done ? (
                          <Check className="size-3.5 shrink-0 text-[color:var(--g)]" aria-label="Done" />
                        ) : (
                          <span className="shrink-0 tabular-nums text-[color:var(--t3)]">
                            {item.durationMinutes}m
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              ) : null}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
