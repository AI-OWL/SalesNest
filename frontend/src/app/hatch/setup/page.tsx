'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HatchSetupRedirectSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function HatchSetupIndexPage() {
  const router = useRouter();
  const { checklist, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  useEffect(() => {
    if (!checklist) return;
    const next = checklist.items.find((i) => !i.completed);
    router.replace(next?.route ?? '/hatch/setup/configure');
  }, [checklist, router]);

  return <HatchSetupRedirectSkeleton />;
}
