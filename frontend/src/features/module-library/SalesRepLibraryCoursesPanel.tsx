'use client'

import { useCallback, useEffect, useState } from 'react'
import type { LibraryCourse } from '@/types/module'
import { LibraryCoursesSection } from '@/components/library/LibraryCoursesSection'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'

type SalesRepLibraryCoursesPanelProps = {
  initialCourses: LibraryCourse[]
}

/** Published Hatch programs for sales reps — same cards and detail flow as admin library. */
export function SalesRepLibraryCoursesPanel({ initialCourses }: SalesRepLibraryCoursesPanelProps) {
  const [courses, setCourses] = useState<LibraryCourse[]>(initialCourses)
  const [loading, setLoading] = useState(initialCourses.length === 0)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchHatchCoursesForLibrary()
      setCourses(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (initialCourses.length === 0) void refresh()
  }, [initialCourses.length, refresh])

  useEffect(() => {
    setCourses(initialCourses)
  }, [initialCourses])

  return (
    <LibraryCoursesSection
      mode="rep"
      initialCourses={courses}
      coursesLoading={loading}
      modules={[]}
      tracks={[]}
      onCoursesChange={setCourses}
      libraryCourseView="published"
    />
  )
}
