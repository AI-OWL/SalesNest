'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isPlatformAdminRole } from '@/lib/auth/roles';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';

/** Keep platform operators out of dealership workspace routes. */
export function PlatformAdminWorkspaceRedirect() {
  const router = useRouter();
  const role = useAuthRole();

  useEffect(() => {
    if (isPlatformAdminRole(role)) {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [role, router]);

  return null;
}
