'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { TeamInvitesWorkspace } from '@/features/invitations/components/TeamInvitesWorkspace';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { PageHeader } from '@/components/ui/PageHeader';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { cn } from '@/lib/utils';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');
  const inPortal = usePathname() === '/admin/teams/invites';

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        overline="Organization"
        title="Invite teammates"
        description="Add teammates by email. They appear on your roster after accepting."
        backHref="/team"
        backLabel="Back to team"
        actions={inPortal ? undefined : (
          <Link
            href="/team"
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] dark:border-white/[0.14] dark:hover:bg-[color:color-mix(in_oklab,var(--s4)_72%,white_28%)]"
          >
            View team
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        )}
      />
      <TeamInvitesWorkspace presetInviteEmail={presetInviteEmail} showHeader={false} />
    </div>
  );
}

function InvitePageContent() {
  return (
    <Suspense
      fallback={
        <div className={cn('mx-auto min-h-[40vh] px-7', WORKSPACE_CONTENT_MAX)}>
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
      requiredRoles={['owner', 'admin']}
      fallbackPath="/home"
      loadingFallback={<RouteMorphLoading variant="embedded" label="Loading invites" />}
    >
      <InvitePageContent />
    </RoleProtectedRoute>
  );
}
