'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Link2,
  MailPlus,
  Users,
  X,
} from 'lucide-react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInviteModal } from '@/features/invitations/components/TeamInviteModal';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';

interface TeamInvitesWorkspaceProps {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
}

export function TeamInvitesWorkspace({
  presetInviteEmail = null,
  showHeader = true,
}: TeamInvitesWorkspaceProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);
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
    void fetchInvitations();
    void checkPaywall();
  }, [fetchInvitations, checkPaywall]);

  useEffect(() => {
    const e = presetInviteEmail?.trim();
    if (!e) return;
    setShowModal(true);
  }, [presetInviteEmail]);

  useEffect(() => {
    if (!successMessage) return;
    const t = window.setTimeout(() => clearSuccess(), 9000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess]);

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(defaultAppHomeForRole(role));
  }, [router, role]);

  const acceptedMembers = useMemo(
    () => invitations.filter((i) => i.status === 'accepted'),
    [invitations],
  );
  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === 'pending'),
    [invitations],
  );
  const recentInvites = useMemo(
    () =>
      [...invitations]
        .filter((i) => i.invite_type === 'email')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 6),
    [invitations],
  );
  const latestInviteLink = inviteLinks[0]?.url ?? '';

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
      {/* ── Page header ── */}
      {showHeader ? (
        <header className="space-y-4 border-b border-[color:var(--line2)] pb-6">
          <div className="flex min-w-0 items-start gap-3">
            <TrainingFlowBackButton
              onBack={goBack}
              tone="subtle"
              ariaLabel="Go back to previous page"
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
                <span>Team</span>
                <ChevronRight className="size-3" />
                <span className="text-[color:var(--t2)]">Invites</span>
              </div>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-[clamp(1.4rem,3vw,1.75rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                    Team &amp; Invites
                  </h1>
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                    Manage your team members and send invitations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <MailPlus className="size-4" />
                  Invite member
                </button>
              </div>
            </div>
          </div>
        </header>
      ) : null}

      {/* ── Banners ── */}
      {successMessage ? (
        <div
          className="flex items-start gap-3 rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-4 py-3 text-[13px] text-[color:var(--t1)]"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" />
          <p className="flex-1 leading-snug">{successMessage}</p>
          <button
            type="button"
            onClick={() => clearSuccess()}
            className="shrink-0 rounded-[6px] p-1 text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="rounded-[10px] border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-400">
          {error}
        </div>
      ) : null}

      {/* ── KPI stat strip ── */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total members', value: acceptedMembers.length, icon: Users },
          { label: 'Pending invites', value: pendingInvites.length, icon: Clock },
          {
            label: 'Invite link',
            value: latestInviteLink ? 'Active' : 'None',
            icon: Link2,
          },
        ].map(({ label, value, icon: Icon }) => (
          <article key={label} className={cn(ENTERPRISE_SURFACE_PANEL, 'px-4 py-3')}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                {label}
              </p>
              <span className="rounded-[6px] bg-[color:var(--s2)] p-1.5 ring-1 ring-[color:var(--line2)]">
                <Icon className="size-3.5 text-[color:var(--blue)]" />
              </span>
            </div>
            <p className="text-[22px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
              {value}
            </p>
          </article>
        ))}
      </div>

      {/* ── Team members card ── */}
      <section className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
        <div className="mb-4">
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Team members</h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
            {acceptedMembers.length} active member{acceptedMembers.length !== 1 ? 's' : ''}
          </p>
        </div>

        {acceptedMembers.length === 0 ? (
          <div className="flex min-h-[120px] flex-col items-center justify-center rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] text-center">
            <Users className="mb-2 size-6 text-[color:var(--t3)]" />
            <p className="text-[13px] font-medium text-[color:var(--t2)]">No active members yet</p>
            <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">Send invites to get started</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-[color:var(--line2)]">
            <table className="min-w-full text-[12px]">
              <thead>
                <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s1)] text-left text-[color:var(--t3)]">
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Email</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {acceptedMembers.map((member, i) => (
                  <tr
                    key={member.id}
                    className={cn(
                      'text-[color:var(--t1)]',
                      i < acceptedMembers.length - 1 && 'border-b border-[color:var(--line2)]',
                    )}
                  >
                    <td className="px-4 py-2.5 font-medium">
                      {member.inviter_name || 'Team member'}
                    </td>
                    <td className="px-4 py-2.5 text-[color:var(--t2)]">{member.email}</td>
                    <td className="px-4 py-2.5 capitalize">
                      {member.role === 'salesrep' ? 'Sales Rep' : member.role}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-[5px] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--blue)]">
                        Active
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pending sub-panel */}
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'mt-4 p-4')}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Pending invitations</h3>
            <span className="text-[11px] text-[color:var(--t3)]">{pendingInvites.length} pending</span>
          </div>
          {pendingInvites.length === 0 ? (
            <p className="text-[12px] text-[color:var(--t3)]">No pending invites right now.</p>
          ) : (
            <div className="space-y-2">
              {pendingInvites.slice(0, 5).map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-[color:var(--t1)]">
                      {invite.email}
                    </p>
                    <p className="text-[11px] text-[color:var(--t3)]">
                      {invite.role === 'salesrep' ? 'Sales Rep' : invite.role}
                    </p>
                  </div>
                  <span className="rounded-[5px] border border-[color:color-mix(in_oklab,var(--blue)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--blue)]">
                    Pending
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Recent invite activity ── */}
      <section className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Recent invite activity</h2>
            <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
              Last {recentInvites.length} email invites
            </p>
          </div>
        </div>
        {recentInvites.length === 0 ? (
          <div className="flex min-h-[80px] items-center justify-center rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)]">
            <p className="text-[12px] text-[color:var(--t3)]">No invite activity yet.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-col gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                    {invite.email}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
                    {new Date(invite.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}{' '}
                    · {invite.role === 'salesrep' ? 'Sales Rep' : invite.role} ·{' '}
                    <span
                      className={cn(
                        'capitalize',
                        invite.status === 'accepted'
                          ? 'text-[color:var(--blue)]'
                          : invite.status === 'pending'
                            ? 'text-[color:var(--blue)]'
                            : 'text-[color:var(--t3)]',
                      )}
                    >
                      {invite.status}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleResend(invite.id)}
                    disabled={!!resendingId || sending}
                    className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.14)] disabled:opacity-50"
                  >
                    {resendingId === invite.id ? 'Resending…' : 'Resend'}
                  </button>
                  {invite.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => handleRevoke(invite.id)}
                      disabled={!!revokingId}
                      className="rounded-[6px] border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-[11px] font-semibold text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {revokingId === invite.id ? 'Revoking…' : 'Revoke'}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Shareable invite link ── */}
      <section className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
        <div className="mb-4 flex items-start gap-3">
          <span className="rounded-[8px] bg-[color:var(--s2)] p-1.5 ring-1 ring-[color:var(--line2)]">
            <Link2 className="size-3.5 text-[color:var(--blue)]" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Shareable invite link</h2>
            <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
              Generate a link anyone can use to join your team.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            readOnly
            value={latestInviteLink}
            placeholder="No invite link generated yet."
            className="h-10 flex-1 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12px] text-[color:var(--t2)] placeholder:text-[color:var(--t3)] focus:outline-none"
          />
          <button
            type="button"
            onClick={async () => {
              if (!latestInviteLink) return;
              await navigator.clipboard.writeText(latestInviteLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
            disabled={!latestInviteLink}
            className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-4 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {copied ? (
              <>
                <Check className="size-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copy link
              </>
            )}
          </button>
        </div>
        {!latestInviteLink ? (
          <p className="mt-3 text-[11px] text-[color:var(--t3)]">
            Use the{' '}
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="text-[color:var(--blue)] underline underline-offset-2"
            >
              Invite member
            </button>{' '}
            dialog → &ldquo;By Link&rdquo; tab to generate one.
          </p>
        ) : null}
      </section>

      {paywallStatus?.message ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-5 py-4')}>
          <p className="text-[12px] text-[color:var(--t2)]">{paywallStatus.message}</p>
        </div>
      ) : null}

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
