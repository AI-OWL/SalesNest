'use client'

import { CourseBuilderStudio } from '@/features/course-builder/CourseBuilderStudio'

export function CourseEngineWizard({ onClose }: { onClose?: () => void }) {
  return <CourseBuilderStudio onClose={onClose} />
}
