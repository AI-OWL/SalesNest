import type { LibraryCourse } from '@/types/module'
import type { HatchEnrollmentListItem } from '@/features/hatch-learning/api'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { parseEnrollmentsList } from '@/features/home/repHomeEnrollmentParsers'
import { listHatchEnrollments } from '@/features/hatch-learning/api'
import { appendDevMockRepHomeEnrollment } from '@/lib/library/devMockLibraryCourse'

export type RepHomeEnrolledCourse = {
  course: LibraryCourse
  enrollmentId: string
  enrollmentStatus: string
  updatedAt: string
}

const COMPLETED_ENROLLMENT = /complete|graduated/i

export function isEnrollmentCompleted(status: string): boolean {
  return COMPLETED_ENROLLMENT.test(status.trim())
}

function courseFromEnrollment(e: HatchEnrollmentListItem): LibraryCourse {
  return {
    id: e.course_id,
    title: e.course_title || 'Training program',
    description: '',
    module_ids: [],
    status: 'published',
    created_at: e.updated_at,
    updated_at: e.updated_at,
    course_source: 'hatch',
  }
}

/** Merge Hatch enrollments with library course rows for home / library cards. */
export async function fetchRepHomeEnrolledCourses(): Promise<RepHomeEnrolledCourse[]> {
  const [enrollmentsRes, libraryCourses] = await Promise.all([
    listHatchEnrollments(),
    fetchHatchCoursesForLibrary(),
  ])
  const enrollments = parseEnrollmentsList(enrollmentsRes)
  const byId = new Map(libraryCourses.map((c) => [c.id, c]))

  const rows = enrollments.map((e) => {
    const matched = byId.get(e.course_id)
    const course: LibraryCourse = matched
      ? { ...matched, title: matched.title || e.course_title }
      : courseFromEnrollment(e)
    return {
      course,
      enrollmentId: e.enrollment_id,
      enrollmentStatus: e.status,
      updatedAt: e.updated_at,
    }
  })
  return appendDevMockRepHomeEnrollment(rows)
}

export function filterRepHomeCourses(
  items: RepHomeEnrolledCourse[],
  filter: 'all' | 'new' | 'completed' | 'left',
): RepHomeEnrolledCourse[] {
  if (filter === 'all') return items
  if (filter === 'completed') {
    return items.filter((x) => isEnrollmentCompleted(x.enrollmentStatus))
  }
  if (filter === 'left') {
    return items.filter((x) => !isEnrollmentCompleted(x.enrollmentStatus))
  }
  const recent = [...items]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .filter((x) => !isEnrollmentCompleted(x.enrollmentStatus))
    .slice(0, 4)
  const recentIds = new Set(recent.map((x) => x.course.id))
  return items.filter((x) => recentIds.has(x.course.id))
}
