/** Enterprise module library — detail (metadata, lessons, assignments). */
export function libraryModuleDetailHref(moduleId: string): string {
  return `/library/${moduleId}`
}

/** Lightweight edit shell after creation flows (full Hatch editor optional). */
export function libraryModuleEditHref(moduleId: string): string {
  return `/library/${moduleId}/edit`
}

/** Hatch admin — full block editor (needs a Hatch draft/active course). */
export function libraryModuleEditorHref(moduleId: string): string {
  return `/hatch/admin/course/modules/${moduleId}`
} 
