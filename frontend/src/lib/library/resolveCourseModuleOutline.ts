import type { LibraryCourse } from '@/types/module'

export type ModuleOutlineItem = { id: string; title: string }

export function resolveLibraryCourseModuleOutline(course: LibraryCourse): ModuleOutlineItem[] {
  if (course.hatch_module_outline?.length) {
    return course.hatch_module_outline
  }
  return course.module_ids.map((id) => ({ id, title: 'Module' }))
}

export function resolveLibraryCourseModuleCount(course: LibraryCourse): number {
  const outline = resolveLibraryCourseModuleOutline(course)
  if (outline.length > 0) return outline.length
  return course.module_ids.length
}

/** True when modules exist as ids only (titles not loaded yet). */
export function courseOutlineIsPlanned(course: LibraryCourse): boolean {
  return (
    course.module_ids.length > 0 &&
    (!course.hatch_module_outline || course.hatch_module_outline.length === 0)
  )
}
