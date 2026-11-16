'use client';

import { OwnerTrainingContentPage } from '@/features/owner-portfolio/OwnerTrainingContentPage';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function OwnerTrainingRoute() {
  const role = useAuthRole();
  const router = useRouter();

  useEffect(() => {
    if (role && !isOwnerRole(role)) router.replace('/dashboard');
  }, [role, router]);

  if (role && !isOwnerRole(role)) return null;
  return <OwnerTrainingContentPage />;
}