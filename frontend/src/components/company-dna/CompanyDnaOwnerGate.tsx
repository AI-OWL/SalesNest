'use client';

import { CompanyDnaPageClient } from '@/components/company-dna/CompanyDnaPageClient';
import { useOwnerTrainingHubRedirect } from '@/components/owner/OwnerWorkspaceLegacyRedirect';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';

export function CompanyDnaOwnerGate() {
  const role = useAuthRole();
  useOwnerTrainingHubRedirect('dna', isOwnerRole(role));
  if (isOwnerRole(role)) return null;
  return <CompanyDnaPageClient />;
}