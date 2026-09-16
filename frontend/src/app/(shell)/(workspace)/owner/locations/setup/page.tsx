'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { OwnerLocationSetupPage } from '@/features/owner-portfolio/OwnerLocationSetupPage';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';

export default function OwnerLocationSetupRoute() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) router.replace('/dashboard');
  }, [role, router]);

  if (role && !isOwnerRole(role)) return null;
  return (
    <Suspense fallback={null}>
      <OwnerLocationSetupPage />
    </Suspense>
  );
}
