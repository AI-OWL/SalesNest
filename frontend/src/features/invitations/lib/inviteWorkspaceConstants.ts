import { Clock, History, Users, type LucideIcon } from 'lucide-react';
import type { TeamInviteActivityTab } from '@/features/invitations/types/teamInviteWorkspace';

export const ROSTER_PAGE_SIZE = 8;
export const PENDING_PAGE_SIZE = 8;
export const RECENT_PAGE_SIZE = 8;

export const EMBEDDED_LIST_MAX_HEIGHT_PX = 280;

export const TEAM_INVITE_SURFACE =
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]';

export type TeamInviteActivityTabConfig = {
  id: TeamInviteActivityTab;
  label: string;
  icon: LucideIcon;
};

export const TEAM_INVITE_ACTIVITY_TABS: TeamInviteActivityTabConfig[] = [
  { id: 'roster', label: 'Roster', icon: Users },
  { id: 'pending', label: 'Pending', icon: Clock },
  { id: 'recent', label: 'History', icon: History },
];

export const EMBEDDED_TEAM_INVITE_TABS = TEAM_INVITE_ACTIVITY_TABS.filter(
  (tab) => tab.id !== 'recent',
);
