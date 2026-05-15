'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';

/** Course path lives on Home; legacy `/hatch/learn` URLs redirect there (or into a module). */
function HatchLearnRedirectInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const section = searchParams.get('section')?.trim();
    if (section) {
      router.replace(`/hatch/learn/modules/${encodeURIComponent(section)}`);
      return;
    }
    router.replace('/home#rep-course-map');
  }, [router, searchParams]);

  return (
    <HatchLearnDashboardShell innerClassName="py-6">
      <HatchLearnHomeSkeleton />
    </HatchLearnDashboardShell>
  );
}

export default function HatchLearnPage() {
  return (
    <Suspense
      fallback={
        <HatchLearnDashboardShell innerClassName="py-6">
          <HatchLearnHomeSkeleton />
        </HatchLearnDashboardShell>
      }
    >
      <HatchLearnRedirectInner />
    </Suspense>
  );
}
