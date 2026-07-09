import { Clock, History, Users, type LucideIcon } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { TeamInviteActivityTab } from '@/features/invitations/types/teamInviteWorkspace';

export const ROSTER_PAGE_SIZE = 8;
export const PENDING_PAGE_SIZE = 8;
export const RECENT_PAGE_SIZE = 8;

export const TEAM_INVITE_LIST_ROW_HEIGHT_PX = 56;

export const EMBEDDED_LIST_MAX_HEIGHT_PX = 280;

/** Fixed list body height on the invite page (8 rows × row height). */
export const TEAM_INVITE_PAGE_LIST_HEIGHT_PX =
  ROSTER_PAGE_SIZE * TEAM_INVITE_LIST_ROW_HEIGHT_PX;

export function teamInviteListBodyHeightPx(pageSize: number) {
  return pageSize * TEAM_INVITE_LIST_ROW_HEIGHT_PX;
}

export const TEAM_INVITE_SURFACE = ENTERPRISE_SURFACE_STATIC;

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
