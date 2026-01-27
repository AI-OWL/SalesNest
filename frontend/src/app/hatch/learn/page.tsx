'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchLearningStore } from '@/store/hatchLearningStore';
import { CourseOverview } from '@/features/hatch-learning';

export default function HatchLearnPage() {
  const router = useRouter();
  const { enrollment, loading, error, initialized, fetchEnrollment } =
    useHatchLearningStore();

  useEffect(() => {
    fetchEnrollment();
  }, [fetchEnrollment]);

  const handleModuleClick = (moduleId: string) => {
    router.push(`/hatch/learn/modules/${moduleId}`);
  };

  if (loading || !initialized) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  if (!enrollment) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">
          No active enrollment found. Contact your manager to get enrolled.
        </p>
      </div>
    );
  }

  return <CourseOverview enrollment={enrollment} onModuleClick={handleModuleClick} />;
}
