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
    /** Company DNA, CRM, invites are under /hatch/admin/*; setup wizard is training + course only. */
    dna: '/hatch/admin/company-dna',
    productContext: '/hatch/admin/product-context',
    crmEnrichment: '/hatch/admin/crm-enrichment',
    configure: isSetup ? '/hatch/setup/configure' : '/hatch/admin/training-structure',
    courseCreate: isSetup ? '/hatch/setup/course' : '/hatch/admin/course/create',
    invite: '/hatch/admin/invite',
    teamProgress: '/hatch/team-progress',
    courseOverview: '/hatch/admin/course',
    adminHome: '/hatch/admin',
  };
}
