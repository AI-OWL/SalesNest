import type { CourseBlueprint } from '@/types/course-blueprint'

export type LabProps = {
  blueprint: CourseBlueprint
  selectedTrimId: string | null
  onSelectTrim: (trimId: string) => void
}
