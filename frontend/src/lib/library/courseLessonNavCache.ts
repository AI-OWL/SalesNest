import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'

export type CachedLibraryCoursePayload = {
  id: string
  title: string
  status?: string
  library_audience?: string | null
  blueprint?: unknown
  blueprint_status?: string | null
  modules: CurriculumModule[]
}

const cache = new Map<string, CachedLibraryCoursePayload>()

export function getCachedLibraryCourse(courseId: string): CachedLibraryCoursePayload | null {
  return cache.get(courseId) ?? null
}

export function setCachedLibraryCourse(courseId: string, data: CachedLibraryCoursePayload): void {
  cache.set(courseId, data)
}

export function clearCachedLibraryCourse(courseId: string): void {
  cache.delete(courseId)
}
