'use client';

import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Legacy route — Admin now lives under Settings (gear icon) as `/settings?tab=admin`. */
export default function OwnerSettingsAdminPage() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) {
      router.replace('/dashboard');
      return;
    }
    router.replace('/settings?tab=admin');
  }, [role, router]);

  return null;
}
