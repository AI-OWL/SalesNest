'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Create team opens inside Your Team → Teams (left list / right panel),
 * not as a separate full-page wizard.
 */
export default function NewTeamRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/team?tab=teams&create=1');
  }, [router]);
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sn-sm text-[color:var(--t3)]">
      Opening team creator…
    </div>
  );
}
