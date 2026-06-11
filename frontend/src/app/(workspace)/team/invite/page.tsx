'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { TeamInvitesWorkspace } from '@/features/invitations/components/TeamInvitesWorkspace';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { PageHeader } from '@/components/ui/PageHeader';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        overline="Organization"
        title="Invite teammates"
        description="Send email invites with login credentials. New members appear on your roster after they accept."
        backHref="/team"
        backLabel="Back to team"
      />
      <TeamInvitesWorkspace presetInviteEmail={presetInviteEmail} showHeader={false} />
    </div>
  );
}

function InvitePageContent() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto min-h-[40vh] max-w-[1400px] px-7">
          <HatchInviteSkeleton />
        </div>
      }
    >
      <InvitePageInner />
    </Suspense>
  );
}

export default function TeamInvitePage() {
  return (
    <RoleProtectedRoute
      requiredRoles={['owner', 'admin', 'manager']}
      fallbackPath="/home"
      loadingFallback={<RouteMorphLoading variant="embedded" label="Loading invites" />}
    >
      <InvitePageContent />
    </RoleProtectedRoute>
  );
}
