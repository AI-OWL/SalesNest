'use client'

import { CourseGenerationStudio } from '@/features/course-generation/CourseGenerationStudio'

export function CourseEngineWizard({ onClose }: { onClose?: () => void }) {
  return <CourseGenerationStudio onClose={onClose} />
}
