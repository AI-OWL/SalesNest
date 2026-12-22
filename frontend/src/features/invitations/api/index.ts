/**
 * Team Invitations API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';

// --- Types ---

export interface InvitationResponse {
  id: string;
  email: string;
  role: string;
  status: string;
  invite_type: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  inviter_name: string | null;
}

export interface InviteLinkResponse {
  id: string;
  token: string;
  url: string;
  role: string;
  max_uses: number | null;
  use_count: number;
  active: boolean;
  created_at: string;
  expires_at: string | null;
}

export interface InvitationListResponse {
  invitations: InvitationResponse[];
  invite_links: InviteLinkResponse[];
  total_invitations: number;
  total_pending: number;
  total_accepted: number;
}

/** Pending and not past ``expires_at`` (matches server-side invite pending rules). */
export function isInvitationPending(
  inv: Pick<InvitationResponse, 'status' | 'expires_at'>,
): boolean {
  if (inv.status !== 'pending') return false;
  if (!inv.expires_at) return true;
  return new Date(inv.expires_at).getTime() >= Date.now();
}

export function invitationDisplayStatus(
  inv: Pick<InvitationResponse, 'status' | 'expires_at'>,
): string {
  if (isInvitationPending(inv)) return 'pending';
  if (inv.status === 'pending') return 'expired';
  return inv.status;
}

export interface ValidateTokenResponse {
  valid: boolean;
  type?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
  role?: string | null;
  email?: string | null;
  inviter_name?: string | null;
  error?: string | null;
}

export interface AcceptInvitationResponse {
  success: boolean;
  profile_id?: string | null;
  organization_id?: string | null;
  role?: string | null;
  requires_personal_setup: boolean;
  message: string;
}

export interface PendingInviteForMeResponse {
  has_pending: boolean;
  invite_token?: string | null;
  organization_name?: string | null;
  email?: string | null;
}

export interface PaywallCheckResponse {
  requires_payment: boolean;
  current_plan: string;
  subscription_status: string;
  team_member_count: number;
  team_member_limit: number;
  message: string;
}

export interface SendInvitationsResponse {
  sent: string[];
  failed: Array<{ email: string; error: string }>;
  total_sent: number;
  requires_payment: boolean;
  /** False when API has no Resend key — invite is saved but no email is delivered */
  email_provider_configured?: boolean;
}

/** Join per-email errors from POST /invitations/send (HTTP 200 with failed[]). */
export function formatInvitationSendFailures(
  failed: SendInvitationsResponse['failed'] | undefined
): string {
  if (!failed?.length) return '';
  return failed.map((f) => `${f.email}: ${f.error}`).join(' · ');
}

export interface PersonalSetupResponse {
  success: boolean;
  profile_id?: string | null;
  setup_completed: boolean;
}

// --- API Functions ---

export type InvitePersonInput = {
  email: string;
  first_name: string;
  last_name: string;
};

export async function sendInvitations(
  emails: string[],
  role: string,
  organizationId?: string,
  invitees?: InvitePersonInput[],
) {
  const people = invitees?.filter((person) => person.email.trim()) ?? [];
  return api.post<SendInvitationsResponse>('/api/invitations/send', {
    emails: people.length > 0 ? people.map((person) => person.email) : emails,
    ...(people.length > 0 ? { invitees: people } : {}),
    role,
    ...(organizationId ? { organization_id: organizationId } : {}),
  });
}

export async function createInviteLink(config: {
  role: string;
  max_uses?: number | null;
  expires_in_days?: number | null;
}) {
  return api.post<InviteLinkResponse>('/api/invitations/create-link', {
    role: config.role,
    max_uses: config.max_uses,
    expires_in_days: config.expires_in_days,
  });
}

export async function listInvitations() {
  return api.get<InvitationListResponse>('/api/invitations/list');
}

export async function revokeInvitation(id: string) {
  return api.post<{ success: boolean; message: string }>(
    `/api/invitations/revoke/${id}`
  );
}

export async function acceptInvitation(token: string) {
  return api.post<AcceptInvitationResponse>(
    `/api/invitations/accept/${token}`
  );
}

export async function fetchPendingInviteForMe() {
  return api.get<PendingInviteForMeResponse>('/api/invitations/pending-for-me');
}

export async function validateToken(token: string) {
  return api.get<ValidateTokenResponse>(
    `/api/invitations/validate/${encodeURIComponent(token)}`,
    { skipAuth: true, timeoutMs: 12_000 },
  );
}

export async function checkPaywall() {
  return api.post<PaywallCheckResponse>('/api/invitations/check-paywall');
}

export async function savePersonalSetup(data: {
  personal_goals: string[];
  focus_areas: string[];
  desired_outcomes: string[];
}) {
  return api.put<PersonalSetupResponse>('/api/invitations/personal-setup', data);
}

export async function completeRepWorkspaceIntegrationsOnboarding() {
  return api.post<{ success: boolean; completed: boolean }>(
    '/api/invitations/rep-workspace-integrations/complete',
    {},
  );
}
