'use client'

import { useEffect, useMemo, useState } from 'react'
import { CoursePlayerShell } from '@/components/course-player/CoursePlayerShell'
import { courseBlueprintSchema } from '@/schemas/course-blueprint.schema'
import type { CourseBlueprint } from '@/types/course-blueprint'
import { attachVehicleStudio } from '@/lib/course/vehicleStudio'
import { mapBlueprintToPlayerCourse } from '@/lib/course/lmsPlayerModel'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'

export function CoursePlayer({
  courseId,
  lessonId,
  lessonKey,
  blueprint: raw,
}: {
  courseId: string
  moduleId: string
  lessonId: string
  lessonKey?: string | null
  lessonHrefs?: Record<string, string>
  blueprint: unknown
}) {
  const parsed = useMemo(() => courseBlueprintSchema.safeParse(raw), [raw])
  const blueprint = useMemo(() => {
    const base = parsed.success ? (parsed.data as CourseBlueprint) : (raw as CourseBlueprint)
    return base?.modules ? attachVehicleStudio(base) : base
  }, [parsed, raw])

  const course = useMemo(
    () => (blueprint?.modules ? mapBlueprintToPlayerCourse(blueprint, courseId) : null),
    [blueprint, courseId],
  )
  const [embed, setEmbed] = useState(false)
  useEffect(() => {
    setEmbed(new URLSearchParams(window.location.search).get('embed') === '1')
  }, [])

  if (!blueprint?.modules || !course) {
    return <p className="p-6 text-sn-sm text-[color:var(--t2)]">This course blueprint could not be loaded.</p>
  }

  return (
    <CoursePlayerShell
      course={course}
      blueprint={blueprint}
      backHref={libraryCourseDetailHref(courseId)}
      catalogHref="/library?tab=courses"
      initialLessonId={lessonKey || lessonId}
      embed={embed}
    />
  )
}
