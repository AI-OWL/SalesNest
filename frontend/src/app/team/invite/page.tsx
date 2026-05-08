'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, Copy, Link2, MailPlus, Users } from 'lucide-react';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInviteModal } from '@/features/invitations/components/TeamInviteModal';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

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
  } = useInvitationsStore();
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchInvitations();
    checkPaywall();
  }, [fetchInvitations, checkPaywall]);

  const acceptedMembers = useMemo(
    () => invitations.filter((invitation) => invitation.status === 'accepted'),
    [invitations]
  );
  const latestInviteLink = inviteLinks[0]?.url || '';

  if (loading) {
    return (
      <div className="mx-auto min-h-[40vh] max-w-5xl">
        <HatchInviteSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0F1115] font-sans text-white">
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white">Team &amp; Invites</h1>
            <p className="mt-1 text-sm text-slate-400">
              Manage your team members and send invitations.
            </p>
          </div>
          <Button
            onClick={() => setShowModal(true)}
            className="h-10 bg-[#58A6FF] px-4 text-white transition-all hover:bg-[#67B0FF] active:scale-[0.99]"
          >
            <MailPlus className="mr-2 h-4 w-4" />
            + Invite Member
          </Button>
        </header>

        <section className="rounded-2xl border border-[#242B35] bg-[#151A21] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.22)]">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Team Members</h2>
              <p className="text-sm text-slate-400">{acceptedMembers.length} members</p>
            </div>
            <Button
              onClick={() => setShowModal(true)}
              className="h-9 bg-[#58A6FF] px-3 text-white transition-all hover:bg-[#67B0FF] active:scale-[0.99]"
            >
              <Users className="mr-1.5 h-4 w-4" />
              Invite
            </Button>
          </div>
          {acceptedMembers.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-[#202733] bg-[#10151C] text-center">
              <div className="mb-3 rounded-full border border-[#28303C] bg-[#131922] p-3">
                <Users className="h-6 w-6 text-slate-200" />
              </div>
              <p className="text-base font-medium text-white">Welcome to your Team</p>
              <p className="mt-1 text-sm text-slate-400">Invite members to get started.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#242B35] bg-[#11161E]">
              <table className="min-w-full divide-y divide-[#222A35] text-sm">
                <thead className="bg-[#10151C] text-left text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202733]">
                  {acceptedMembers.map((member) => (
                    <tr key={member.id} className="text-slate-200">
                      <td className="px-4 py-3">{member.inviter_name || 'Team member'}</td>
                      <td className="px-4 py-3">{member.email}</td>
                      <td className="px-4 py-3">
                        {member.role === 'salesrep' ? 'Sales Rep' : member.role}
                      </td>
                      <td className="px-4 py-3 text-emerald-300">Active</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <table className="hidden">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
          </table>
        </section>

        <section className="rounded-2xl border border-[#242B35] bg-[#151A21] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.22)]">
          <h3 className="text-base font-semibold text-white">Shareable Invite Link</h3>
          <p className="mt-1 text-sm text-slate-400">Generate a link anyone can use to join your team.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Input
              readOnly
              value={latestInviteLink}
              placeholder="No invite link generated yet."
              className="h-10 border-[#232A35] bg-[#10151C] text-white placeholder:text-slate-500"
            />
            <Button
              onClick={async () => {
                if (!latestInviteLink) return;
                await navigator.clipboard.writeText(latestInviteLink);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
              disabled={!latestInviteLink}
              className="h-10 bg-[#58A6FF] text-white transition-all hover:bg-[#67B0FF] active:scale-[0.99]"
            >
              {copied ? (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  Copy Link
                </>
              )}
            </Button>
          </div>
        </section>

        {(error || successMessage || paywallStatus?.message) && (
          <section className="rounded-2xl border border-[#242B35] bg-[#151A21] p-4 text-sm">
            {error ? <p className="text-rose-400">{error}</p> : null}
            {successMessage ? <p className="text-emerald-400">{successMessage}</p> : null}
            {paywallStatus?.message ? <p className="text-slate-400">{paywallStatus.message}</p> : null}
          </section>
        )}
      </div>
      <TeamInviteModal
        open={showModal}
        onClose={() => setShowModal(false)}
        sending={sending}
        initialEmail={presetInviteEmail}
        onSendInvites={sendInvitations}
        onCreateInviteLink={createInviteLink}
      />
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
