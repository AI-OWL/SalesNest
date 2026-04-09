'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Loader2, Users, AlertTriangle } from 'lucide-react';
import { useInvitationsStore } from '@/store/invitationsStore';
import {
  InviteEmailForm,
  InviteLinkGenerator,
  InvitationTable,
  InviteLinkTable,
  SeatUsageBar,
} from '@/features/invitations/components';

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
    fetchInvitations,
    sendInvitations,
    createInviteLink,
    revokeInvitation,
    checkPaywall,
    clearError,
  } = useInvitationsStore();

  useEffect(() => {
    fetchInvitations();
    checkPaywall();
  }, [fetchInvitations, checkPaywall]);

  const paywallBlocking = paywallStatus?.requires_payment ?? false;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen ">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Users className="w-7 h-7 text-primary" />
          <h1 className="text-2xl font-bold">Team Invitations</h1>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription className="flex items-center justify-between">
              {error}
              <Button variant="ghost" size="sm" onClick={clearError}>
                Dismiss
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Paywall Banner */}
        {paywallBlocking && (
          <Alert className="border-warning/30 bg-warning/10">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <AlertDescription className="flex items-center justify-between">
              <span>{paywallStatus?.message || 'Upgrade your plan to invite more team members.'}</span>
              <Button
                variant="gradient"
                size="sm"
                onClick={() => window.location.href = '/pricing'}
              >
                Upgrade Plan
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Seat Usage */}
        {paywallStatus && (
          <Card>
            <CardContent className="pt-6">
              <SeatUsageBar
                used={paywallStatus.team_member_count}
                limit={paywallStatus.team_member_limit}
              />
            </CardContent>
          </Card>
        )}

        {/* Email Invite Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Invite by Email</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteEmailForm
              initialEmail={presetInviteEmail}
              onSend={async (emails, role, hatchRequired) => {
                await sendInvitations(emails, role, hatchRequired);
              }}
              sending={sending}
              disabled={paywallBlocking}
            />
          </CardContent>
        </Card>

        {/* Invite Link Generator */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Shareable Invite Link</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteLinkGenerator
              onGenerate={createInviteLink}
              sending={sending}
              disabled={paywallBlocking}
            />
          </CardContent>
        </Card>

        {/* Invitations Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Sent Invitations</CardTitle>
          </CardHeader>
          <CardContent>
            <InvitationTable
              invitations={invitations}
              onRevoke={revokeInvitation}
            />
          </CardContent>
        </Card>

        {/* Invite Links Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Invite Links</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteLinkTable
              links={inviteLinks}
              onDeactivate={revokeInvitation}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function InvitePageContent() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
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
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <InvitePageContent />
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
