'use client'

import type { ReactNode } from 'react'
import { useParams } from 'next/navigation'
import { LibraryLessonDetailClient } from '@/components/library/LibraryLessonDetailClient'

/**
 * Lives above [lessonId] so next/prev lesson navigation updates params
 * without remounting the lesson shell (no loading flash).
 */
export default function LibraryLessonsLayout({ children }: { children: ReactNode }) {
  const params = useParams()
  const courseId = typeof params?.courseId === 'string' ? params.courseId : ''
  const moduleId = typeof params?.moduleId === 'string' ? params.moduleId : ''
  const lessonId = typeof params?.lessonId === 'string' ? params.lessonId : ''
  if (!courseId || !moduleId || !lessonId) return <>{children}</>
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <LibraryLessonDetailClient
        courseId={courseId}
        moduleId={moduleId}
        lessonId={lessonId}
      />
      {/* Keep the page slot mounted so App Router soft-nav stays valid; UI is above. */}
      <div hidden aria-hidden="true">
        {children}
      </div>
    </div>
  )
}
