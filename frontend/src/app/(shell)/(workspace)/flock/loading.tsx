'use client';

import { DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

export default function FlockLoading() {
  useAppTopLoader(true);
  return (
    <div aria-busy aria-label="Loading flock" className="mx-auto w-full max-w-2xl px-4 py-6">
      <DropSkeletons />
    </div>
  );
}
