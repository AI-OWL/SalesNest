'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { OwnerLocationSetupPage } from '@/features/owner-portfolio/OwnerLocationSetupPage';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

export default function OwnerLocationSetupRoute() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) router.replace('/dashboard');
  }, [role, router]);

  if (role && !isOwnerRole(role)) return null;
  return (
    <Suspense fallback={<RouteMorphLoading variant="embedded" label="Loading setup" />}>
      <OwnerLocationSetupPage />
    </Suspense>
  );
}
