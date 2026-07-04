'use client';

import { useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ModulePreviewView } from '@/features/hatch-admin/components/preview';
import { HatchModulePreviewSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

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
    router.push('/library');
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
    return <HatchModulePreviewSkeleton />;
  }

  if (!coursePreview) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">No course found.</p>
        <Button variant="outline" onClick={handleBack}>
          Back to The Lab
        </Button>
      </div>
    );
  }

  if (!currentModule) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">Module not found.</p>
        <Button variant="outline" onClick={handleBack}>
          Back to The Lab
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
