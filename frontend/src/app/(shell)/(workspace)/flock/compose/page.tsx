'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Composer } from '@/features/deal-feed';
import { listDrops } from '@/features/deal-feed/api';
import { DROP_COLUMN_FRAME } from '@/features/deal-feed/components/DropColumn';
import { FlockShell, FlockTopBar, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { flockCopy } from '@/lib/wording/flock';

export default function FlockComposePage() {
  const router = useRouter();
  const floor = useQuery({ queryKey: ['flock', 'drops', 'compose'], queryFn: () => listDrops() });
  return (
    <FlockShell>
      <div className={DROP_COLUMN_FRAME}>
        <FlockTopBar title={flockCopy.dropCta} />
        {floor.isLoading ? <p className="px-4 py-6 text-[15px] text-[color:var(--t3)]">{flockCopy.loading}</p> : null}
        {floor.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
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
      </div>
    </FlockShell>
  );
}
