/**
 * Temporary UI-test course cards + detail (mock data only).
 * DELETE this file and remove imports when done testing.
 */
import type { LibraryCourse } from '@/types/module'
import type { RepHomeEnrolledCourse } from '@/features/home/repHomeEnrolledCourses'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'

/** Flip to `false` to hide dummy courses without deleting this file. */
export const DEV_MOCK_LIBRARY_COURSE_ENABLED =
  process.env.NODE_ENV === 'development'

export const DEV_MOCK_LIBRARY_COURSE_ID = 'dev-mock-course-ui-test'
export const DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS_ID = 'dev-mock-course-in-progress'

const now = () => new Date().toISOString()

const MOCK_BLOCKS = (prefix: string, moduleIndex: number) => [
  {
    id: `${prefix}-block-${moduleIndex}-1`,
    block_type: 'intro',
    order_index: 0,
    title: 'Program overview',
  },
  {
    id: `${prefix}-block-${moduleIndex}-2`,
    block_type: 'read_content',
    order_index: 1,
    title: 'Core concepts',
  },
  {
    id: `${prefix}-block-${moduleIndex}-3`,
    block_type: 'activity_roleplay',
    order_index: 2,
    title: 'Practice scenario',
  },
]

function buildMockDetail(
  course: LibraryCourse,
  modulePrefix: string,
  options?: { emptyModuleIndexes?: number[] },
): (typeof DEV_MOCK_LIBRARY_COURSE_DETAIL) {
  const empty = new Set(options?.emptyModuleIndexes ?? [])
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    status: 'published',
    library_audience: course.library_audience ?? null,
    updated_at: now(),
    stale_module_count: 0,
    modules: (course.hatch_module_outline ?? []).map(
      (m, i): CurriculumModule => ({
        id: m.id,
        title: m.title,
        description: `Mock module ${i + 1} for layout testing.`,
        order_index: i,
        status: 'published',
        content_blocks: empty.has(i) ? [] : MOCK_BLOCKS(modulePrefix, i + 1),
      }),
    ),
  }
}

/** Completed — for “Done” state on home path. */
export const DEV_MOCK_LIBRARY_COURSE: LibraryCourse = {
  id: DEV_MOCK_LIBRARY_COURSE_ID,
  title: '[UI test] Enterprise discovery playbook',
  description:
    'Dummy program (completed) — mock modules only, not wired to Hatch learn.',
  module_ids: [
    'dev-mock-mod-1',
    'dev-mock-mod-2',
    'dev-mock-mod-3',
    'dev-mock-mod-4',
  ],
  status: 'published',
  created_at: now(),
  updated_at: now(),
  course_source: 'mock',
  library_audience: 'custom',
  hatch_module_outline: [
    { id: 'dev-mock-mod-1', title: 'ICP & territory planning' },
    { id: 'dev-mock-mod-2', title: 'Discovery call framework' },
    { id: 'dev-mock-mod-3', title: 'Objection handling lab' },
    { id: 'dev-mock-mod-4', title: 'Closing & next steps' },
  ],
}

/** In progress — for Active / not-done state on home path. */
export const DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS: LibraryCourse = {
  id: DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS_ID,
  title: '[UI test] New hire sales ramp',
  description:
    'Dummy program (in progress) — use to test active course card and path state.',
  module_ids: [
    'dev-mock-ih-mod-1',
    'dev-mock-ih-mod-2',
    'dev-mock-ih-mod-3',
  ],
  status: 'published',
  created_at: now(),
  updated_at: now(),
  course_source: 'mock',
  library_audience: 'new_hire',
  hatch_module_outline: [
    { id: 'dev-mock-ih-mod-1', title: 'Product & positioning basics' },
    { id: 'dev-mock-ih-mod-2', title: 'Discovery & qualification' },
    { id: 'dev-mock-ih-mod-3', title: 'Demo & close fundamentals' },
  ],
}

export const DEV_MOCK_LIBRARY_COURSES: LibraryCourse[] = [
  DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS,
  DEV_MOCK_LIBRARY_COURSE,
]

export const DEV_MOCK_LIBRARY_COURSE_DETAIL = buildMockDetail(
  DEV_MOCK_LIBRARY_COURSE,
  'dev-mock',
)

const DEV_MOCK_DETAIL_BY_ID: Record<string, ReturnType<typeof buildMockDetail>> = {
  [DEV_MOCK_LIBRARY_COURSE_ID]: DEV_MOCK_LIBRARY_COURSE_DETAIL,
  [DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS_ID]: buildMockDetail(
    DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS,
    'dev-mock-ih',
    { emptyModuleIndexes: [2] },
  ),
}

export function getDevMockLibraryCourseDetail(
  courseId: string,
): ReturnType<typeof buildMockDetail> | null {
  return DEV_MOCK_DETAIL_BY_ID[courseId] ?? null
}

export function isDevMockLibraryCourseId(courseId: string): boolean {
  return courseId in DEV_MOCK_DETAIL_BY_ID
}

export type DevMockProgressMode = 'completed' | 'in_progress'

export function getDevMockProgressMode(courseId: string): DevMockProgressMode | null {
  if (courseId === DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS_ID) return 'in_progress'
  if (courseId === DEV_MOCK_LIBRARY_COURSE_ID) return 'completed'
  return null
}

export function appendDevMockLibraryCourses(courses: LibraryCourse[]): LibraryCourse[] {
  if (!DEV_MOCK_LIBRARY_COURSE_ENABLED) return courses
  const existing = new Set(courses.map((c) => c.id))
  const toAdd = DEV_MOCK_LIBRARY_COURSES.filter((c) => !existing.has(c.id))
  if (toAdd.length === 0) return courses
  return [...toAdd, ...courses]
}

export function appendDevMockRepHomeEnrollment(
  items: RepHomeEnrolledCourse[],
): RepHomeEnrolledCourse[] {
  if (!DEV_MOCK_LIBRARY_COURSE_ENABLED) return items
  const existing = new Set(items.map((x) => x.course.id))
  const mocks: RepHomeEnrolledCourse[] = []

  if (!existing.has(DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS_ID)) {
    mocks.push({
      course: DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS,
      enrollmentId: 'dev-mock-enrollment-in-progress',
      enrollmentStatus: 'in_progress',
      updatedAt: now(),
    })
  }
  if (!existing.has(DEV_MOCK_LIBRARY_COURSE_ID)) {
    mocks.push({
      course: DEV_MOCK_LIBRARY_COURSE,
      enrollmentId: 'dev-mock-enrollment-ui-test',
      enrollmentStatus: 'completed',
      updatedAt: now(),
    })
  }
  if (mocks.length === 0) return items
  return [...mocks, ...items]
}
