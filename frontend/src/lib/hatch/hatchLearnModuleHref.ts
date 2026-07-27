/**
 * Build hatch learner module URLs with course/enrollment scope so multi-enrollment
 * orgs never hit AmbiguousEnrollmentError on the module player.
 */
export function hatchLearnModuleHref(
  moduleId: string,
  options?: {
    courseId?: string | null
    enrollmentId?: string | null
    blockId?: string | null
  },
): string {
  const id = moduleId.trim()
  const params = new URLSearchParams()
  const courseId = options?.courseId?.trim()
  const enrollmentId = options?.enrollmentId?.trim()
  const blockId = options?.blockId?.trim()
  if (courseId) params.set('course_id', courseId)
  if (enrollmentId) params.set('enrollment_id', enrollmentId)
  if (blockId) params.set('blockId', blockId)
  const q = params.toString()
  return `/hatch/learn/modules/${encodeURIComponent(id)}${q ? `?${q}` : ''}`
}
