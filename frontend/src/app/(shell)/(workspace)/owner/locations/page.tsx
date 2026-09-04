'use client';

import { OwnerBranchGate } from '@/features/owner-portfolio/branch-picker/OwnerBranchGate';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Owner-only full-bleed branch gate (no sidenav). */
export default function OwnerLocationsPage() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) router.replace('/dashboard');
  }, [role, router]);

  if (role && !isOwnerRole(role)) return null;
  return <OwnerBranchGate />;
}
