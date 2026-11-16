'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { ownerTrainingHref } from '@/lib/owner/ownerTrainingUrlState';

type Props = {
  /** Default hub tab after redirect. */
  area?: 'dna' | 'courses' | 'portfolio';
};

export function OwnerTrainingLegacyRedirect({ area = 'portfolio' }: Props) {
  const role = useAuthRole();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (role && !isOwnerRole(role)) {
      router.replace('/dashboard');
      return;
    }
    if (role == null) return;

    const params = new URLSearchParams(searchParams.toString());
    params.set('area', area);
    router.replace(`/owner/training?${params.toString()}`);
  }, [area, role, router, searchParams]);

  if (role && !isOwnerRole(role)) return null;
  return <OwnerPageLoading />;
}