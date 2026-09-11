'use client';

import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Legacy route — Portfolio settings live under `/settings?tab=owner_users`. */
export default function OwnerSettingsAdminPage() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) {
      router.replace('/dashboard');
      return;
    }
    router.replace('/settings?tab=owner_users');
  }, [role, router]);

  return null;
}
