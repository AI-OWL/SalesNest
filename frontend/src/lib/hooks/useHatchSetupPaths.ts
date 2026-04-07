'use client';

import { usePathname } from 'next/navigation';

/**
 * Hatch owner setup wizard lives under /hatch/setup/*; legacy admin URLs stay under /hatch/admin/*.
 */
export function useHatchSetupPaths() {
  const pathname = usePathname() || '';
  const isSetup = pathname.startsWith('/hatch/setup');

  return {
    isSetup,
    dashboard: '/hatch/dashboard',
    dna: isSetup ? '/hatch/setup/dna' : '/hatch/admin/company-dna',
    messaging: isSetup ? '/hatch/setup/messaging' : '/hatch/admin/product-context',
    configure: isSetup ? '/hatch/setup/configure' : '/hatch/admin/training-structure',
    courseCreate: isSetup ? '/hatch/setup/course' : '/hatch/admin/course/create',
    invite: isSetup ? '/hatch/setup/invite' : '/hatch/admin/invite',
    teamProgress: '/hatch/team-progress',
    ownerAnalytics: '/hatch/analytics',
    courseOverview: '/hatch/admin/course',
    adminHome: '/hatch/admin',
  };
}
