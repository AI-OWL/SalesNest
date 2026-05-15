'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInvitesWorkspace } from '@/features/invitations/components/TeamInvitesWorkspace';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');
  const { loading } = useInvitationsStore();

  if (loading) {
    return (
      <div className={cn('flex min-h-0 flex-1 flex-col', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <div className="mx-auto min-h-[40vh] max-w-5xl">
            <HatchInviteSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <TeamInvitesWorkspace
          presetInviteEmail={presetInviteEmail}
          showHeader
          redirectAfterInviteSuccess
        />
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
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager']} fallbackPath="/home">
        <AppShell enterpriseFrame>
          <InvitePageContent />
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
