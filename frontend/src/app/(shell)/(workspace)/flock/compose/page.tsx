'use client';

import { useRouter } from 'next/navigation';
import { Composer } from '@/features/deal-feed';
import { FlockShell } from '@/features/deal-feed/components/FlockFrame';

export default function FlockComposePage() {
  const router = useRouter();
  return (
    <FlockShell>
      <Composer canWrite onPosted={(id) => router.push(`/flock/${id}`)} />
    </FlockShell>
  );
}
