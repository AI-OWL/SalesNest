'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { AssignPanel } from '@/features/course-builder/AssignPanel'
import { ReviewWorkbench } from '@/features/course-builder/ReviewWorkbench'
import { getDraft, type CourseModule } from '@/features/course-builder/api'

export default function CourseReviewPage() {
  const params = useParams()
  const courseId = typeof params?.courseId === 'string' ? params.courseId : ''
  const [title, setTitle] = useState('Review course')
  const [modules, setModules] = useState<CourseModule[]>([])

  useEffect(() => {
    if (!courseId) return
    void getDraft(courseId).then((res) => {
      if (res.data?.title) setTitle(res.data.title)
    })
  }, [courseId])

  if (!courseId) return null
  const approved = modules.length > 0 && modules.every((module) => module.approval_status === 'approved')

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 py-4">
      <div>
        <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">{title}</h1>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
          Approve each grounded module, then assign the course to teams or members.
        </p>
      </div>
      <ReviewWorkbench courseId={courseId} onModules={setModules} />
      <AssignPanel courseId={courseId} modulesApproved={approved} />
    </div>
  )
}
