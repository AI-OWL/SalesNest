'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { TeamCallsClient } from '@/features/team/calls/TeamCallsClient';

export default function TeamCallsPage() {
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

  return <TeamCallsClient />;
}
