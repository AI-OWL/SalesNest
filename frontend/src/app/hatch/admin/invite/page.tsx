'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Mail,
  Link2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  listInvitations,
  type InvitationListResponse,
} from '@/features/invitations/api';

function formatInviteStatus(status: string): string {
  if (status === 'pending') return 'Pending';
  if (status === 'accepted') return 'Accepted';
  if (status === 'expired') return 'Expired';
  if (status === 'cancelled') return 'Revoked';
  return status.replace(/_/g, ' ');
}

function emailStatusBreakdownFromList(
  inviteList: InvitationListResponse | null,
): { label: string; count: number }[] {
  if (!inviteList?.invitations.length) return [];
  const counts = new Map<string, number>();
  for (const inv of inviteList.invitations) {
    counts.set(inv.status, (counts.get(inv.status) ?? 0) + 1);
  }
  const order = ['pending', 'accepted', 'expired', 'cancelled'];
  const entries = [...counts.entries()].sort((a, b) => {
    const ia = order.indexOf(a[0]);
    const ib = order.indexOf(b[0]);
    if (ia === -1 && ib === -1) return a[0].localeCompare(b[0]);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
  return entries.map(([status, count]) => ({
    label: formatInviteStatus(status),
    count,
  }));
}

function joinedViaLinkCount(inviteList: InvitationListResponse | null): number {
  if (!inviteList?.invite_links.length) return 0;
  return inviteList.invite_links.reduce((sum, l) => sum + l.use_count, 0);
}

export default function InvitePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { dashboard, checklist, loading, fetchDashboard } =
    useHatchAdminStore();
  const [inviteList, setInviteList] = useState<InvitationListResponse | null>(
    null,
  );
  const [inviteListLoading, setInviteListLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setInviteListLoading(true);
      const result = await listInvitations();
      if (!cancelled) {
        if (result.data) setInviteList(result.data);
        setInviteListLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && !dashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!dashboard || !checklist) return null;

  const incompleteSteps = checklist.items.filter(
    (i) => !i.completed && i.key !== 'invite_new_hires',
  );
  const setupReady = incompleteSteps.length === 0;

  const emailStatusBreakdown = emailStatusBreakdownFromList(inviteList);
  const joinedViaLink = joinedViaLinkCount(inviteList);

  const emailTotal =
    inviteList?.total_invitations ?? dashboard.invited_count ?? 0;

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Invite New Hires
        </h1>
        <p className="text-muted-foreground mt-1">
          Invite your team members to start their Hatch onboarding journey.
        </p>
      </div>

      {/* Status Card */}
      <div className="p-6 rounded-xl bg-card border border-border">
        {setupReady ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Setup Complete
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Your Hatch program is configured and ready. Invite new hires to
                get started with their onboarding.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <Button onClick={() => router.push('/team/invite')}>
                <UserPlus className="w-4 h-4 mr-2" />
                Invite New Hires
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-6 h-6 text-warning" />
              <div>
                <h2 className="font-semibold text-foreground">
                  Setup Incomplete
                </h2>
                <p className="text-sm text-muted-foreground">
                  Complete the following steps before inviting new hires.
                </p>
              </div>
            </div>
            <div className="space-y-2 ml-9">
              {incompleteSteps.map((step) => (
                <button
                  key={step.key}
                  onClick={() => router.push(step.route)}
                  className="flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground">
                    {step.order}
                  </span>
                  {step.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Invite Stats */}
      <div className="p-4 rounded-xl bg-card border border-border space-y-4">
        <p className="text-sm text-muted-foreground">Invitations sent</p>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 rounded-lg bg-muted p-2 shrink-0">
              <Mail className="w-5 h-5 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                Email invitations
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sent to specific addresses from Team invite
              </p>
              {inviteListLoading ? (
                <div className="flex items-center gap-2 mt-2">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    Loading…
                  </span>
                </div>
              ) : (
                <>
                  <p className="text-2xl font-bold text-foreground tabular-nums mt-1">
                    {emailTotal}
                  </p>
                  {emailStatusBreakdown.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {emailStatusBreakdown.map(({ label, count }) => (
                        <li key={label}>
                          <span className="text-foreground font-medium tabular-nums">
                            {count}
                          </span>{' '}
                          {label.toLowerCase()}
                        </li>
                      ))}
                    </ul>
                  ) : emailTotal === 0 ? (
                    <p className="text-xs text-muted-foreground mt-2">
                      No email invites yet.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </div>
          <UserPlus className="w-8 h-8 text-muted-foreground shrink-0 hidden sm:block" />
        </div>

        <div className="border-t border-border pt-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-muted p-2 shrink-0">
              <Link2 className="w-5 h-5 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                Joined via shared link
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                People who accepted using an invite link
              </p>
              {inviteListLoading ? (
                <div className="flex items-center gap-2 mt-2">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <p className="text-2xl font-bold text-foreground tabular-nums mt-1">
                  {joinedViaLink}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button
          variant="outline"
          onClick={() => router.push(paths.configure)}
        >
          Back
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push(paths.dashboard)}
        >
          Dashboard
        </Button>
      </div>
    </div>
  );
}
