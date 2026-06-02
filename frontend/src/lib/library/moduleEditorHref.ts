/** Canonical Hatch library course detail URL. */
export function libraryCourseDetailHref(
  courseId: string,
  opts?: { moduleId?: string | null },
): string {
  const cid = courseId.trim()
  const base = `/library/courses/${encodeURIComponent(cid)}`
  const mid = typeof opts?.moduleId === 'string' ? opts.moduleId.trim() : ''
  return mid && mid !== cid ? `${base}#module-${encodeURIComponent(mid)}` : base
}

/**
 * Legacy module deep-link — prefer {@link libraryCourseDetailHref} when you know the course id.
 * `/library/[id]` resolves course vs module ids and redirects to the course detail page.
 */
export function libraryModuleDetailHref(moduleId: string, courseId?: string | null): string {
  const mid = moduleId.trim()
  const cid = typeof courseId === 'string' ? courseId.trim() : ''
  if (cid) return libraryCourseDetailHref(cid, { moduleId: mid })
  return `/library/${encodeURIComponent(mid)}`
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
export function libraryModuleEditorHref(
  moduleId: string,
  courseId?: string | null,
  blockId?: string | null,
): string {
  const base = `/hatch/admin/course/modules/${encodeURIComponent(moduleId)}`
  const params = new URLSearchParams()
  const cid = typeof courseId === 'string' ? courseId.trim() : ''
  const bid = typeof blockId === 'string' ? blockId.trim() : ''
  if (cid) params.set('courseId', cid)
  if (bid) params.set('lesson', bid)
  const q = params.toString()
  return q ? `${base}?${q}` : base
}
