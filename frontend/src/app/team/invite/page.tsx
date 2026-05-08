'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInvitesWorkspace } from '@/features/invitations/components/TeamInvitesWorkspace';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');
  const { loading } = useInvitationsStore();

  if (loading) {
    return (
      <div className="mx-auto min-h-[40vh] max-w-5xl">
        <HatchInviteSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0F1115] font-sans text-white">
      <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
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
        <AppShell>
          <InvitePageContent />
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
