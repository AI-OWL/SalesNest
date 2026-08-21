'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { TrainingPracticeHistoryClient } from '@/features/training/TrainingPracticeHistoryClient';

export default function AdminTrainingPracticeHistoryPage() {
  const router = useRouter();
  const { role, initialized: authInitialized } = useAuthStore();

  useEffect(() => {
    if (!authInitialized || !role) return;
    if (role !== 'admin' && role !== 'salesrep') {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [authInitialized, role, router]);

  if (role && role !== 'admin' && role !== 'salesrep') {
    return null;
  }

  return (
    <TrainingPracticeHistoryClient
      variant={role === 'salesrep' ? 'rep' : 'admin'}
    />
  );
}
