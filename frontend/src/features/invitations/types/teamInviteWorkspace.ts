import type { InvitationResponse } from '@/features/invitations/api';
import type { TeamMember } from '@/features/settings/api';

export type TeamInviteActivityTab = 'roster' | 'pending' | 'recent';

export type TeamInviteWorkspaceProps = {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
  /** Tighter layout for settings modal / settings page. */
  embedded?: boolean;
};

export type TeamInviteCounts = {
  rosterCount: number;
  pendingCount: number;
  repCount: number;
};

export type TeamInviteActivityHandlers = {
  onResend: (inviteId: string) => void | Promise<void>;
  onRevoke: (inviteId: string) => void | Promise<void>;
};

export type TeamInviteActivityState = {
  tab: TeamInviteActivityTab;
  onTabChange: (tab: TeamInviteActivityTab) => void;
  loading: boolean;
  embedded: boolean;
  rosterMembers: TeamMember[];
  pendingInvites: InvitationResponse[];
  recentInvites: InvitationResponse[];
  resendingId: string | null;
  sending: boolean;
  revokingId: string | null;
} & TeamInviteActivityHandlers;
