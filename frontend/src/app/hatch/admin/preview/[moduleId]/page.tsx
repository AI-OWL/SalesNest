'use client';

import { useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ModulePreviewView } from '@/features/hatch-admin/components/preview';

export default function ModulePreviewPage() {
  const params = useParams();
  const router = useRouter();
  const moduleId = params.moduleId as string;

  const { coursePreview, loadingCoursePreview, fetchCoursePreview } = useHatchAdminStore();

  useEffect(() => {
    if (!coursePreview) {
      fetchCoursePreview();
    }
  }, [coursePreview, fetchCoursePreview]);

  const sortedModules = useMemo(() => {
    if (!coursePreview) return [];
    return [...coursePreview.modules].sort((a, b) => a.order_index - b.order_index);
  }, [coursePreview]);

  const moduleIndex = useMemo(() => {
    return sortedModules.findIndex((m) => m.id === moduleId);
  }, [sortedModules, moduleId]);

  const currentModule = sortedModules[moduleIndex] || null;

  const prevModule = moduleIndex > 0 ? sortedModules[moduleIndex - 1] : null;
  const nextModule = moduleIndex < sortedModules.length - 1 ? sortedModules[moduleIndex + 1] : null;

  const handleBack = () => {
    router.push('/hatch/admin/course');
  };

  const handlePrevModule = () => {
    if (prevModule) {
      router.push(`/hatch/admin/preview/${prevModule.id}`);
    }
  };

  const handleNextModule = () => {
    if (nextModule) {
      router.push(`/hatch/admin/preview/${nextModule.id}`);
    }
  };

  if (loadingCoursePreview && !coursePreview) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!coursePreview) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">No course found.</p>
        <Button variant="outline" onClick={handleBack}>
          Back to Course
        </Button>
      </div>
    );
  }

  if (!currentModule) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">Module not found.</p>
        <Button variant="outline" onClick={handleBack}>
          Back to Course
        </Button>
      </div>
    );
  }

  return (
    <ModulePreviewView
      module={currentModule}
      moduleIndex={moduleIndex}
      totalModules={sortedModules.length}
      onBack={handleBack}
      onPrev={prevModule ? handlePrevModule : undefined}
      onNext={nextModule ? handleNextModule : undefined}
      prevModuleTitle={prevModule?.title}
      nextModuleTitle={nextModule?.title}
    />
  );
}
