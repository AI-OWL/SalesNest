'use client';

import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { ownerTrainingHref } from '@/lib/owner/ownerTrainingUrlState';

type Target = 'dna' | 'courses';

/** When owners hit standalone library or company DNA, send them to the training hub. */
export function useOwnerTrainingHubRedirect(target: Target, enabled: boolean) {
  const role = useAuthRole();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!enabled || !isOwnerRole(role) || !pathname) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('area', target);
    router.replace(`${ownerTrainingHref(target).split('?')[0]}?${params.toString()}`);
  }, [enabled, pathname, role, router, searchParams, target]);
}