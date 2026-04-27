'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AdminModuleView } from '@/features/hatch-course/components/AdminModuleView';
import { HatchModuleEditorSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function ModuleEditorPage() {
  const params = useParams();
  const moduleId = params.moduleId as string;

  const { course, loading, fetchCourseWithFallback } =
    useHatchCourseStore();

  useEffect(() => {
    fetchCourseWithFallback();
  }, [fetchCourseWithFallback]);

  if (loading || !course) {
    return <HatchModuleEditorSkeleton />;
  }

  return <AdminModuleView moduleId={moduleId} courseId={course.id} />;
}
