'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, CheckCircle2, Copy, MailPlus, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInviteModal } from '@/features/invitations/components/TeamInviteModal';

interface TeamInvitesWorkspaceProps {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
  /** When true (e.g. standalone `/team/invite`), after a successful send navigate to Settings → Team & invites */
  redirectAfterInviteSuccess?: boolean;
}

/** Workspace tokens — matches `tokens.css` / Analytics & Workspace (neutral charcoal, product blue). */
const surfaceCard =
  'rounded-2xl border border-white/[0.09] bg-[#1c1c1f] shadow-[0_10px_30px_rgba(0,0,0,0.22)]';
const surfaceInset =
  'rounded-xl border border-white/[0.09] bg-[#161618]';
const textPrimary = 'text-[#f5f5f7]';
const textMuted = 'text-[#86868b]';
const btnPrimary =
  'border-0 bg-[#4f8ef7] text-white shadow-none hover:bg-[#3d7de0] active:scale-[0.99] disabled:opacity-40';
const inputInvite =
  'h-10 border border-white/[0.09] bg-[#161618] text-[#f5f5f7] placeholder:text-[#86868b] shadow-none ' +
  'focus-visible:border-[#4f8ef7] focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/25 focus-visible:ring-offset-0 focus-visible:outline-none';

export function TeamInvitesWorkspace({
  presetInviteEmail = null,
  showHeader = true,
  redirectAfterInviteSuccess = false,
}: TeamInvitesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    invitations,
    inviteLinks,
    paywallStatus,
    sending,
    error,
    successMessage,
    fetchInvitations,
    sendInvitations,
    createInviteLink,
    revokeInvitation,
    checkPaywall,
    clearSuccess,
  } = useInvitationsStore();
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    fetchInvitations(true);
    checkPaywall();
  }, [fetchInvitations, checkPaywall]);

  useEffect(() => {
    if (!successMessage) return;
    const t = window.setTimeout(() => clearSuccess(), 9000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess]);

  const onInviteEmailSuccess = useCallback(() => {
    if (!redirectAfterInviteSuccess) return;
    if (pathname === '/settings') return;
    router.replace('/settings?tab=team');
  }, [pathname, redirectAfterInviteSuccess, router]);

  const acceptedMembers = useMemo(
    () => invitations.filter((invitation) => invitation.status === 'accepted'),
    [invitations]
  );
  const pendingInvites = useMemo(
    () => invitations.filter((invitation) => invitation.status === 'pending'),
    [invitations]
  );
  const recentInvites = useMemo(
    () =>
      [...invitations]
        .filter((invitation) => invitation.invite_type === 'email')
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        .slice(0, 6),
    [invitations]
  );
  const latestInviteLink = inviteLinks[0]?.url || '';

  const handleResend = async (inviteId: string) => {
    const invite = invitations.find((item) => item.id === inviteId);
    if (!invite) return;
    setResendingId(inviteId);
    try {
      await sendInvitations([invite.email], invite.role || 'salesrep', invite.hatch_required);
    } finally {
      setResendingId(null);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setRevokingId(inviteId);
    try {
      await revokeInvitation(inviteId);
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {(successMessage || error) ? (
        <div className="space-y-2">
          {successMessage ? (
            <div
              className="flex items-start gap-3 rounded-xl border border-[#4f8ef7]/35 bg-[#4f8ef7]/12 px-4 py-3 text-sm text-[#e8f1ff]"
              role="status"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#4f8ef7]" aria-hidden />
              <p className="min-w-0 flex-1 leading-snug">{successMessage}</p>
              <button
                type="button"
                onClick={() => clearSuccess()}
                className="shrink-0 rounded-md p-1 text-[#8eb8fb] transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}
          {error ? (
            <div className="rounded-xl border border-[#ff453a]/30 bg-[#ff453a]/10 px-4 py-3 text-sm text-[#ff6961]">
              {error}
            </div>
          ) : null}
        </div>
      ) : null}

      {showHeader ? (
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className={`text-2xl font-semibold ${textPrimary}`}>Team &amp; Invites</h1>
            <p className={`mt-1 text-sm ${textMuted}`}>
              Manage your team members and send invitations.
            </p>
          </div>
          <Button onClick={() => setShowModal(true)} className={`h-10 px-4 ${btnPrimary}`}>
            <MailPlus className="mr-2 h-4 w-4" />
            + Invite Member
          </Button>
        </header>
      ) : null}

      <section className={`p-5 ${surfaceCard}`}>
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className={`text-lg font-semibold ${textPrimary}`}>Team Members</h2>
            <p className={`text-sm ${textMuted}`}>{acceptedMembers.length} members</p>
          </div>
          <Button onClick={() => setShowModal(true)} className={`h-9 px-3 ${btnPrimary}`}>
            <Users className="mr-1.5 h-4 w-4" />
            Invite
          </Button>
        </div>
        {acceptedMembers.length === 0 ? (
          <div
            className={`flex min-h-[140px] flex-col items-center justify-center px-4 text-center ${surfaceInset}`}
          >
            <div
              className={`mb-3 rounded-full border border-white/[0.09] bg-[#1c1c1f] p-3`}
            >
              <Users className={`h-6 w-6 ${textPrimary}`} />
            </div>
            <p className={`text-base font-medium ${textPrimary}`}>Welcome to your Team</p>
            <p className={`mt-1 text-sm ${textMuted}`}>
              No active members yet. Send invites to get started.
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${surfaceInset}`}>
            <table className="min-w-full divide-y divide-white/[0.06] text-sm">
              <thead className={`bg-[#0f0f11] text-left ${textMuted}`}>
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {acceptedMembers.map((member) => (
                  <tr key={member.id} className={textPrimary}>
                    <td className="px-4 py-3">{member.inviter_name || 'Team member'}</td>
                    <td className="px-4 py-3">{member.email}</td>
                    <td className="px-4 py-3">
                      {member.role === 'salesrep' ? 'Sales Rep' : member.role}
                    </td>
                    <td className="px-4 py-3 text-[#6ea8ff]">Active</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={`mt-5 p-4 ${surfaceInset}`}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className={`text-sm font-semibold ${textPrimary}`}>Pending Invitations</h3>
            <span className={`text-xs ${textMuted}`}>{pendingInvites.length} pending</span>
          </div>
          {pendingInvites.length === 0 ? (
            <p className={`text-sm ${textMuted}`}>No pending invites right now.</p>
          ) : (
            <div className="space-y-2">
              {pendingInvites.slice(0, 4).map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0f0f11] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className={`truncate text-sm ${textPrimary}`}>{invite.email}</p>
                    <p className={`text-xs ${textMuted}`}>
                      {invite.role === 'salesrep' ? 'Sales Rep' : invite.role}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#4f8ef7]/35 bg-[#4f8ef7]/12 px-2 py-0.5 text-xs text-[#8eb8fb]">
                    Pending
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`mt-4 p-4 ${surfaceInset}`}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className={`text-sm font-semibold ${textPrimary}`}>Recently Sent Invites</h3>
            <span className={`text-xs ${textMuted}`}>{recentInvites.length} recent</span>
          </div>
          {recentInvites.length === 0 ? (
            <p className={`text-sm ${textMuted}`}>No recent invite activity yet.</p>
          ) : (
            <div className="space-y-2">
              {recentInvites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0f0f11] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className={`truncate text-sm ${textPrimary}`}>{invite.email}</p>
                    <p className={`text-xs ${textMuted}`}>
                      {new Date(invite.created_at).toLocaleDateString()} ·{' '}
                      {invite.role === 'salesrep' ? 'Sales Rep' : invite.role} ·{' '}
                      {invite.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleResend(invite.id)}
                      disabled={!!resendingId || sending}
                      className={`h-8 px-3 text-xs ${btnPrimary}`}
                    >
                      {resendingId === invite.id ? 'Resending…' : 'Resend'}
                    </Button>
                    {invite.status === 'pending' ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleRevoke(invite.id)}
                        disabled={!!revokingId}
                        className="h-8 border border-white/[0.12] bg-transparent px-3 text-xs text-[#f5f5f7] transition-all hover:bg-white/[0.06]"
                      >
                        {revokingId === invite.id ? 'Revoking…' : 'Revoke'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className={`p-5 ${surfaceCard}`}>
        <h3 className={`text-base font-semibold ${textPrimary}`}>Shareable Invite Link</h3>
        <p className={`mt-1 text-sm ${textMuted}`}>Generate a link anyone can use to join your team.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Input
            readOnly
            value={latestInviteLink}
            placeholder="No invite link generated yet."
            className={inputInvite}
          />
          <Button
            onClick={async () => {
              if (!latestInviteLink) return;
              await navigator.clipboard.writeText(latestInviteLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
            disabled={!latestInviteLink}
            className={`h-10 ${btnPrimary}`}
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

      {paywallStatus?.message ? (
        <section className={`p-4 text-sm ${surfaceCard}`}>
          <p className={textMuted}>{paywallStatus.message}</p>
        </section>
      ) : null}

      <TeamInviteModal
        open={showModal}
        onClose={() => setShowModal(false)}
        sending={sending}
        initialEmail={presetInviteEmail}
        onSendInvites={sendInvitations}
        onCreateInviteLink={createInviteLink}
        onSendSuccess={onInviteEmailSuccess}
      />
    </div>
  );
}
