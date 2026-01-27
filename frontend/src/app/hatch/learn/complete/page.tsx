'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchLearningStore } from '@/store/hatchLearningStore';
import { useAuthStore } from '@/store/authStore';
import { GraduationCelebration } from '@/features/hatch-learning';

export default function HatchCompletePage() {
  const router = useRouter();
  const { enrollment, progress, loading, fetchEnrollment, fetchProgress, graduate } =
    useHatchLearningStore();
  const { fetchProfile } = useAuthStore();

  useEffect(() => {
    fetchEnrollment();
    fetchProgress();
  }, [fetchEnrollment, fetchProgress]);

  const handleContinue = async () => {
    // Call graduate endpoint to flip hatch_required to false
    const result = await graduate();
    if (result?.success) {
      // Refresh profile so ProtectedRoute sees hatch_required=false
      await fetchProfile();
      router.replace('/dashboard');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const courseName = enrollment?.course_title || 'Hatch Program';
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
