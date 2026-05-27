'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { TeamInvitesWorkspace } from '@/features/invitations/components/TeamInvitesWorkspace';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <TeamInvitesWorkspace presetInviteEmail={presetInviteEmail} showHeader />
      </div>
    </div>
  );
}

function InvitePageContent() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto min-h-[40vh] max-w-5xl">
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
