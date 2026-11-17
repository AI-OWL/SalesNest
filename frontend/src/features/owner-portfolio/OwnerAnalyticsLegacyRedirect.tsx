'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import type { OwnerAnalyticsArea } from '@/lib/analytics/ownerAnalyticsUrlState';

type Props = {
  area: OwnerAnalyticsArea;
};

/** Sends legacy `/owner/people` (etc.) URLs to the tabbed analytics hub, keeping inner `section` params. */
export function OwnerAnalyticsLegacyRedirect({ area }: Props) {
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
    router.replace(`/owner/analytics?${params.toString()}`);
  }, [area, role, router, searchParams]);

  if (role && !isOwnerRole(role)) return null;
  return <OwnerPageLoading />;
}
