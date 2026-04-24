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
    dashboard: '/dashboard',
    dna: isSetup ? '/hatch/setup/dna' : '/hatch/admin/company-dna',
    /** Product & messaging — B2B setup wizard vs admin */
    messaging: isSetup ? '/hatch/setup/messaging' : '/hatch/admin/product-context',
    /** Alias for admin product context (Company DNA flows) */
    productContext: '/hatch/admin/product-context',
    crmEnrichment: '/hatch/admin/crm-enrichment',
    configure: isSetup ? '/hatch/setup/configure' : '/hatch/admin/training-structure',
    courseCreate: isSetup ? '/hatch/setup/course' : '/hatch/admin/course/create',
    /** First-time course from Company DNA; falls back in UI when not set. */
    courseGeneration: '/hatch/admin/generate-course',
    invite: '/hatch/admin/invite',
    teamProgress: '/hatch/team-progress',
    courseOverview: '/lab',
    adminHome: '/hatch/admin',
  };
}
