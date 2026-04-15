'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { Button } from '@/components/ui/button';
import { AlertTriangle, CheckCircle, Loader2, Users } from 'lucide-react';
import { useInvitationsStore } from '@/store/invitationsStore';
import {
  InviteEmailForm,
  InviteLinkGenerator,
  InvitationTable,
  InviteLinkTable,
  SeatUsageBar,
} from '@/features/invitations/components';
import { ChapterLabel, SetupHeadline, IconCircle } from '@/features/hatch-setup/components';

function InvitePageInner() {
  const searchParams = useSearchParams();
  const presetInviteEmail = searchParams.get('email');
  const {
    invitations,
    inviteLinks,
    paywallStatus,
    loading,
    sending,
    error,
    successMessage,
    fetchInvitations,
    sendInvitations,
    createInviteLink,
    revokeInvitation,
    checkPaywall,
    clearError,
    clearSuccess,
  } = useInvitationsStore();

  useEffect(() => {
    fetchInvitations();
    checkPaywall();
  }, [fetchInvitations, checkPaywall]);

  const paywallBlocking = paywallStatus?.requires_payment ?? false;

  if (loading) {
    return (
      <SnHatchPageCanvas>
        <div className="mx-auto flex min-h-[40vh] max-w-5xl items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </SnHatchPageCanvas>
    );
  }

  return (
    <SnHatchPageCanvas>
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <IconCircle size={48} filled={false} className="mx-auto shrink-0 sm:mx-0">
            <Users className="h-5 w-5" strokeWidth={2} />
          </IconCircle>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <ChapterLabel>Hatch · Team</ChapterLabel>
            <SetupHeadline as="h1" className="mt-1.5">
              Team invitations
            </SetupHeadline>
            <p className="mx-auto mt-1.5 max-w-xl text-[13px] font-normal leading-snug text-muted-foreground sm:mx-0">
              Add teammates by email or a shareable link. Matches your Hatch onboarding settings when you require it.
            </p>
            <p className="mt-2 text-center text-[12px] text-muted-foreground sm:text-left">
              <Link
                href="/hatch/admin/invite"
                className="font-medium text-violet-800 underline-offset-4 hover:underline dark:text-violet-300"
              >
                Hatch setup wizard
              </Link>
              <span className="text-muted-foreground"> · </span>
              <Link
                href="/hatch/admin/team-progress"
                className="font-medium text-violet-800 underline-offset-4 hover:underline dark:text-violet-300"
              >
                Team progress
              </Link>
            </p>
          </div>
        </header>

        <div className="hatch-setup-well space-y-5 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5 dark:border-transparent dark:bg-transparent dark:shadow-none">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <div className="flex items-center justify-between gap-3">
                <span>{error}</span>
                <Button variant="ghost" size="sm" className="shrink-0 text-destructive hover:text-destructive" onClick={clearError}>
                  Dismiss
                </Button>
              </div>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-950 dark:text-emerald-50"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-start gap-2">
                  <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <span>{successMessage}</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-emerald-900 hover:text-emerald-950 dark:text-emerald-100 dark:hover:text-white"
                  onClick={clearSuccess}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          ) : null}

          {paywallBlocking ? (
            <div className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2 text-sm text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                <span>{paywallStatus?.message || 'Upgrade your plan to invite more team members.'}</span>
              </div>
              <Button size="sm" className="shrink-0" onClick={() => (window.location.href = '/pricing')}>
                Upgrade plan
              </Button>
            </div>
          ) : null}

          {paywallStatus ? (
            <div className="hatch-setup-tile rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
              <SeatUsageBar used={paywallStatus.team_member_count} limit={paywallStatus.team_member_limit} />
            </div>
          ) : null}

          <div className="hatch-setup-tile space-y-4 rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
            <ChapterLabel>Invite by email</ChapterLabel>
            <InviteEmailForm
              initialEmail={presetInviteEmail}
              onSend={(emails, role, hatchRequired) =>
                sendInvitations(emails, role, hatchRequired)
              }
              sending={sending}
              disabled={paywallBlocking}
            />
          </div>

          <div className="hatch-setup-tile space-y-4 rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
            <ChapterLabel>Shareable invite link</ChapterLabel>
            <InviteLinkGenerator onGenerate={createInviteLink} sending={sending} disabled={paywallBlocking} />
          </div>

          <div className="hatch-setup-tile space-y-4 rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
            <ChapterLabel>Sent invitations</ChapterLabel>
            <InvitationTable invitations={invitations} onRevoke={revokeInvitation} />
          </div>

          <div className="hatch-setup-tile space-y-4 rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
            <ChapterLabel>Invite links</ChapterLabel>
            <InviteLinkTable links={inviteLinks} onDeactivate={revokeInvitation} />
          </div>
        </div>
      </div>
    </SnHatchPageCanvas>
  );
}

function InvitePageContent() {
  return (
    <Suspense
      fallback={
        <SnHatchPageCanvas>
          <div className="mx-auto flex min-h-[40vh] max-w-5xl items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </SnHatchPageCanvas>
      }
    >
      <InvitePageInner />
    </Suspense>
  );
}

export default function TeamInvitePage() {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <InvitePageContent />
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
