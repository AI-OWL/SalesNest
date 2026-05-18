/** Enterprise module library — detail (metadata, lessons, assignments). */
export function libraryModuleDetailHref(moduleId: string): string {
  return `/library/${moduleId}`
}

/** Lightweight edit shell after creation flows (full Hatch editor optional). */
export function libraryModuleEditHref(moduleId: string): string {
  return `/library/${moduleId}/edit`
}

/**
 * Hatch admin — full block editor.
 * Pass `courseId` when opening from a specific Hatch program (library course detail) so the editor
 * loads that course instead of whichever draft/active course `fetchCourseWithFallback` returns.
 */
export function libraryModuleEditorHref(moduleId: string, courseId?: string | null): string {
  const base = `/hatch/admin/course/modules/${encodeURIComponent(moduleId)}`
  const cid = typeof courseId === 'string' ? courseId.trim() : ''
  if (cid) return `${base}?courseId=${encodeURIComponent(cid)}`
  return base
}
