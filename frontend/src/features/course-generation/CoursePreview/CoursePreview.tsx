'use client'

import Link from 'next/link'
import type { SyllabusOutline } from '@/features/course-generation/types'

export function CoursePreview({
  outline,
  courseId,
  demo,
}: {
  outline: SyllabusOutline
  courseId: string | null
  demo: boolean
}) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">{outline.title}</h1>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{outline.goal}</p>
      </div>
      <ol className="space-y-2">
        {outline.modules.map((module, index) => (
          <li key={module.id} className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Module {index + 1}</p>
            <p className="mt-1 text-sn-sm font-semibold text-[color:var(--t1)]">{module.title}</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{module.summary}</p>
          </li>
        ))}
      </ol>
      {courseId && !demo ? (
        <Link
          href={`/library/courses/${courseId}`}
          className="inline-flex h-10 items-center rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90"
        >
          Open generated course
        </Link>
      ) : (
        <p className="text-sn-sm text-[color:var(--t2)]">Demo preview only. Turn off demo mode to persist a live course.</p>
      )}
    </div>
  )
}
