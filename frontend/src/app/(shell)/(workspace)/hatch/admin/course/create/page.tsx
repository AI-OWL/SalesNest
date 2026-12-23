'use client'

import { useRouter } from 'next/navigation'
import { CourseEngineWizard } from '@/components/course/CourseEngineWizard'

export default function CreateCoursePage() {
  const router = useRouter()
  return (
    <div className="mx-auto w-full max-w-2xl py-6">
      <CourseEngineWizard onClose={() => router.push('/library?tab=courses')} />
    </div>
  )
}
