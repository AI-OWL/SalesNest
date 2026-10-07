'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Composer } from '@/features/deal-feed';
import { listDrops } from '@/features/deal-feed/api';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { flockCopy } from '@/lib/wording/flock';

export default function FlockComposePage() {
  const router = useRouter();
  const floor = useQuery({ queryKey: ['flock', 'drops', 'compose'], queryFn: () => listDrops() });
  return (
    <FlockShell>
      {floor.isLoading ? <p className="text-base text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {floor.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3">
          <p className="text-sm text-[color:var(--t2)]">{flockCopy.loadError}</p>
          <button type="button" className={flockButtonClass()} onClick={() => void floor.refetch()}>
            {flockCopy.retry}
          </button>
        </div>
      ) : null}
      {floor.data ? (
        <Composer
          canWrite={floor.data.can_write}
          dealers={floor.data.dealers}
          needsAssignment={floor.data.needs_assignment}
          onPosted={(id) => router.push(`/flock/${id}`)}
        />
      ) : null}
    </FlockShell>
  );
}
