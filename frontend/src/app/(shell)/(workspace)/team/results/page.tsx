'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import TeamResultsView from '@/features/team/results/TeamResultsView';

export default function TeamResultsPage() {
  const router = useRouter();
  const { role, initialized: authInitialized } = useAuthStore();

  useEffect(() => {
    if (!authInitialized || !role) return;
    if (role !== 'admin') {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [authInitialized, role, router]);

  if (role && role !== 'admin') {
    return null;
  }

  return <TeamResultsView />;
}
