'use client';

import { OwnerPortfolioAnalyticsPage } from '@/features/owner-portfolio/OwnerPortfolioAnalyticsPage';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function OwnerAnalyticsRoute() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) router.replace('/dashboard');
  }, [role, router]);

  if (role && !isOwnerRole(role)) return null;
  return <OwnerPortfolioAnalyticsPage />;
}
