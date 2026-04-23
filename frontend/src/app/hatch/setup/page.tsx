'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';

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

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
      <Loader2 className="h-8 w-8 animate-spin" />
      <p className="text-sm">Opening your setup…</p>
    </div>
  );
}
