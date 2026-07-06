import { fetchPendingInviteForMe } from '@/features/invitations/api';
import {
  canProceedWithPendingInviteLogin,
  clearInviteAcceptStarted,
  inviteLandingHref,
  inviteTokenFromAcceptPath,
} from '@/lib/auth/inviteAuth';
import { userMustChangePassword } from '@/lib/auth/mustChangePassword';

export type PendingInviteLoginBlock = {
  inviteToken: string;
  organizationName?: string | null;
  inviteEmail?: string | null;
};

/** Whether an authenticated user with a pending invite may continue past login. */
export async function resolvePendingInviteLoginBlock(
  redirectFromQuery: string | null | undefined,
  organizationId: string | null | undefined,
  options?: {
    profile?: unknown;
    user?: { user_metadata?: Record<string, unknown> | null } | null;
  },
): Promise<PendingInviteLoginBlock | null> {
  if (userMustChangePassword(options?.profile, options?.user)) {
    return null;
  }

  if (organizationId) return null;

  if (canProceedWithPendingInviteLogin(redirectFromQuery)) {
    return null;
  }

  const redirectToken = inviteTokenFromAcceptPath(redirectFromQuery);
  const pending = await fetchPendingInviteForMe();
  if (!pending.data?.has_pending || !pending.data.invite_token) {
    return null;
  }

  return {
    inviteToken: pending.data.invite_token,
    organizationName: pending.data.organization_name,
    inviteEmail: pending.data.email,
  };
}

export function pendingInviteBlockFromRedirect(
  redirectFromQuery: string | null | undefined,
): PendingInviteLoginBlock | null {
  const redirectToken = inviteTokenFromAcceptPath(redirectFromQuery);
  if (!redirectToken || canProceedWithPendingInviteLogin(redirectFromQuery)) {
    return null;
  }
  return { inviteToken: redirectToken };
}

export function inviteHrefForLoginBlock(block: PendingInviteLoginBlock): string {
  return inviteLandingHref(block.inviteToken);
}

export { clearInviteAcceptStarted };
