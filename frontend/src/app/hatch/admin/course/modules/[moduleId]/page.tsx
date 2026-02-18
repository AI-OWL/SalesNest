'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AdminModuleView } from '@/features/hatch-course/components/AdminModuleView';

export default function ModuleEditorPage() {
  const params = useParams();
  const moduleId = params.moduleId as string;

  const { course, loading, fetchCourseWithFallback } =
    useHatchCourseStore();

  useEffect(() => {
    fetchCourseWithFallback();
  }, [fetchCourseWithFallback]);

  if (loading || !course) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return <AdminModuleView moduleId={moduleId} courseId={course.id} />;
}
