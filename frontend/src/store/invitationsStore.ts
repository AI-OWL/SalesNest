/**
 * Invitations Store
 *
 * Manages state for team invitations and invite links.
 * Follows the same Zustand pattern as hatchAdminStore.ts.
 */

import { create } from 'zustand';
import {
  type InvitationResponse,
  type InviteLinkResponse,
  type PaywallCheckResponse,
  type SendInvitationsResponse,
  formatInvitationSendFailures,
  listInvitations,
  sendInvitations as sendInvitationsApi,
  createInviteLink as createInviteLinkApi,
  revokeInvitation as revokeInvitationApi,
  checkPaywall as checkPaywallApi,
} from '@/features/invitations/api';

interface InvitationsState {
  // Data
  invitations: InvitationResponse[];
  inviteLinks: InviteLinkResponse[];
  paywallStatus: PaywallCheckResponse | null;
  totalInvitations: number;
  totalPending: number;
  totalAccepted: number;

  // UI state
  loading: boolean;
  sending: boolean;
  error: string | null;
  successMessage: string | null;
  initialized: boolean;

  // Actions
  /** Pass `true` to refetch even when already initialized (e.g. after navigation or mutation). */
  fetchInvitations: (force?: boolean) => Promise<void>;
  sendInvitations: (
    emails: string[],
    role: string,
    organizationId?: string,
    invitees?: { email: string; first_name: string; last_name: string }[],
  ) => Promise<SendInvitationsResponse | null>;
  createInviteLink: (config: {
    role: string;
    max_uses?: number | null;
    expires_in_days?: number | null;
  }) => Promise<InviteLinkResponse | null>;
  revokeInvitation: (id: string) => Promise<boolean>;
  checkPaywall: () => Promise<void>;
  clearError: () => void;
  clearSuccess: () => void;
  reset: () => void;
}

export const useInvitationsStore = create<InvitationsState>((set, get) => ({
  // Initial state
  invitations: [],
  inviteLinks: [],
  paywallStatus: null,
  totalInvitations: 0,
  totalPending: 0,
  totalAccepted: 0,
  loading: false,
  sending: false,
  error: null,
  successMessage: null,
  initialized: false,

  fetchInvitations: async (force = false) => {
    const { initialized, loading } = get();
    if (!force && (initialized || loading)) return;
    set({ loading: true, error: null });
    try {
      const result = await listInvitations();
      if (result.error) {
        set({ error: result.error, loading: false, initialized: true });
        return;
      }
      if (result.data) {
        set({
          invitations: result.data.invitations,
          inviteLinks: result.data.invite_links,
          totalInvitations: result.data.total_invitations,
          totalPending: result.data.total_pending,
          totalAccepted: result.data.total_accepted,
          loading: false,
          initialized: true,
        });
      }
    } catch {
      set({ error: 'Failed to load invitations', loading: false, initialized: true });
    }
  },

  sendInvitations: async (emails, role, organizationId, invitees) => {
    set({ sending: true, error: null, successMessage: null });
    try {
      const result = await sendInvitationsApi(emails, role, organizationId, invitees);
      if (result.error) {
        set({ error: result.error, sending: false, successMessage: null });
        return null;
      }
      const data = result.data;
      if (!data) {
        set({ error: 'Failed to send invitations', sending: false, successMessage: null });
        return null;
      }
      if (data.requires_payment) {
        set({ sending: false, initialized: false });
        await get().checkPaywall();
        return data;
      }
      const failed = data.failed ?? [];
      const failureMsg = formatInvitationSendFailures(failed) || null;
      const sentCount = data.sent?.length ?? 0;
      const sentAny = sentCount > 0;
      const emailConfigured = data.email_provider_configured !== false;
      const inviteSuccessCopy =
        sentCount === 1 ? 'Invite sent.' : `${sentCount} invites sent.`;
      const emailNotice =
        sentAny && !emailConfigured
          ? ' No email was sent — the API needs RESEND_API_KEY (Resend) to deliver invite mail. Invites still work from the pending list / invite link.'
          : sentAny && emailConfigured
            ? sentCount === 1
              ? ' They should receive an email shortly.'
              : ' Recipients should receive emails shortly.'
            : '';
      if (failureMsg) {
        set({
          error: failureMsg,
          successMessage: sentAny ? `${inviteSuccessCopy}${emailNotice}` : null,
          sending: false,
          initialized: false,
        });
        if (sentAny) {
          get().fetchInvitations(true);
        }
        return data;
      }
      set({
        sending: false,
        initialized: false,
        successMessage: sentAny ? `${inviteSuccessCopy}${emailNotice}` : null,
      });
      get().fetchInvitations(true);
      return data;
    } catch {
      set({ error: 'Failed to send invitations', sending: false, successMessage: null });
      return null;
    }
  },

  createInviteLink: async (config) => {
    set({ sending: true, error: null, successMessage: null });
    try {
      const result = await createInviteLinkApi(config);
      if (result.error) {
        set({ error: result.error, sending: false });
        return null;
      }
      set({ sending: false, initialized: false });
      get().fetchInvitations(true);
      return result.data;
    } catch {
      set({ error: 'Failed to create invite link', sending: false });
      return null;
    }
  },

  revokeInvitation: async (id) => {
    set({ error: null });
    try {
      const result = await revokeInvitationApi(id);
      if (result.error) {
        set({ error: result.error });
        return false;
      }
      set({ initialized: false });
      get().fetchInvitations(true);
      return true;
    } catch {
      set({ error: 'Failed to revoke invitation' });
      return false;
    }
  },

  checkPaywall: async () => {
    try {
      const result = await checkPaywallApi();
      if (result.data) {
        set({ paywallStatus: result.data });
      }
    } catch {
      console.error('Failed to check paywall');
    }
  },

  clearError: () => set({ error: null }),

  clearSuccess: () => set({ successMessage: null }),

  reset: () => {
    set({
      invitations: [],
      inviteLinks: [],
      paywallStatus: null,
      totalInvitations: 0,
      totalPending: 0,
      totalAccepted: 0,
      loading: false,
      sending: false,
      error: null,
      successMessage: null,
      initialized: false,
    });
  },
}));
