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
    /** Direct URL to the legacy product & messaging editor (not a setup wizard step). */
    productContext: '/hatch/admin/product-context',
    crmEnrichment: isSetup ? '/hatch/setup/crm-enrichment' : '/hatch/admin/crm-enrichment',
    configure: isSetup ? '/hatch/setup/configure' : '/hatch/admin/training-structure',
    courseCreate: isSetup ? '/hatch/setup/course' : '/hatch/admin/course/create',
    invite: isSetup ? '/hatch/setup/invite' : '/hatch/admin/invite',
    teamProgress: '/hatch/team-progress',
    courseOverview: '/hatch/admin/course',
    adminHome: '/hatch/admin',
  };
}
