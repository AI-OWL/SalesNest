'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHatchLearningStore } from '@/store/hatchLearningStore';
import { useAuthStore } from '@/store/authStore';
import { GraduationCelebration } from '@/features/hatch-learning';
import { HatchCelebrationSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

function HatchCompleteInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course_id');
  const enrollmentId = searchParams.get('enrollment_id');
  const { enrollment, progress, loading, fetchEnrollment, fetchProgress, graduate } =
    useHatchLearningStore();
  const { fetchProfile } = useAuthStore();

  useEffect(() => {
    void fetchEnrollment({ courseId, enrollmentId });
    void fetchProgress({ courseId, enrollmentId });
  }, [fetchEnrollment, fetchProgress, courseId, enrollmentId]);

  const handleContinue = async () => {
    const result = await graduate();
    if (result?.success) {
      await fetchProfile();
      router.replace('/home');
    }
  };

  if (loading) {
    return <HatchCelebrationSkeleton />;
  }

  const courseName = enrollment?.course_title || 'Your course';
  const stats = {
    completedModules: progress?.completed_modules || enrollment?.completed_modules || 0,
    totalModules: progress?.total_modules || enrollment?.total_modules || 0,
    totalTimeSeconds: progress?.total_time_spent_seconds || 0,
  };

  return (
    <GraduationCelebration
      courseName={courseName}
      stats={stats}
      onContinue={handleContinue}
    />
  );
}

export default function HatchCompletePage() {
  return (
    <Suspense fallback={<HatchCelebrationSkeleton />}>
      <HatchCompleteInner />
    </Suspense>
  );
}
