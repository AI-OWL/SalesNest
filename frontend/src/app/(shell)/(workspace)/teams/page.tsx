'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Legacy /teams list → canonical Teams tab (left list / right detail). */
export default function TeamsPageRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/team?tab=teams');
  }, [router]);
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sn-sm text-[color:var(--t3)]">
      Opening Teams…
    </div>
  );
}
