'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

export default function LeaderboardPage() {
  const router = useRouter();
  const { role, initialized } = useAuthStore();

  useEffect(() => {
    if (!initialized || !role) return;
    if (role === 'salesrep') {
      router.replace('/hatch/learn/leaderboard');
    } else {
      router.replace('/team?tab=rankings');
    }
  }, [initialized, role, router]);

  return null;
}
