/** Shared completion semantics for library / wizard generation UI. */

export type CourseGenerationOutcome =
  | 'success'
  | 'not_created'
  | 'no_lessons'
  | 'partial'

export function courseGenerationOutcome(
  moduleCount: number,
  modulesWithLessons: number,
  warning?: string | null,
): CourseGenerationOutcome {
  if (moduleCount <= 0) return 'not_created'
  if (warning && /only generated for 0 of/i.test(warning)) return 'no_lessons'
  if (modulesWithLessons <= 0) return 'no_lessons'
  if (modulesWithLessons < moduleCount) return 'partial'
  return 'success'
}

export function courseCanOpenFromGeneration(
  moduleCount: number,
  modulesWithLessons: number,
  warning?: string | null,
  courseResolved = false,
): boolean {
  if (!courseResolved) return false
  if (moduleCount <= 0) return false
  const outcome = courseGenerationOutcome(moduleCount, modulesWithLessons, warning)
  return outcome === 'success' || outcome === 'partial'
}
