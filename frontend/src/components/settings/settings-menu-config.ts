import type { LucideIcon } from 'lucide-react';
import {
  User,
  Shield,
  Users,
  HelpCircle,
  Plug,
  Bell,
  Building2,
} from 'lucide-react';
import { isOwnerRole } from '@/lib/auth/roles';

export type TabId =
  | 'profile'
  | 'security'
  | 'team'
  | 'pricing'
  | 'help'
  | 'appearance'
  | 'assistant'
  | 'privacy'
  | 'admin';

export type SettingsMenuRow =
  | { kind: 'tab'; id: TabId; label: string; icon: LucideIcon; badge?: string | null }
  | { kind: 'link'; href: string; label: string; icon: LucideIcon; trailing?: 'chevron' };

export interface SettingsMenuSection {
  rows: SettingsMenuRow[];
}

export const SETTINGS_MENU_SECTIONS: SettingsMenuSection[] = [
  {
    rows: [
      { kind: 'tab', id: 'profile', label: 'My profile', icon: User },
      { kind: 'tab', id: 'security', label: 'Account & security', icon: Shield },
      { kind: 'tab', id: 'team', label: 'Team & invites', icon: Users, badge: 'NEW' },
      { kind: 'tab', id: 'admin', label: 'Admin', icon: Building2 },
    ],
  },
  {
    rows: [
      { kind: 'link', href: '/notifications', label: 'Notifications', icon: Bell, trailing: 'chevron' },
    ],
  },
  {
    rows: [{ kind: 'tab', id: 'help', label: 'Get help', icon: HelpCircle }],
  },
];

export const MOBILE_SETTINGS_TABS: { id: TabId; label: string }[] = SETTINGS_MENU_SECTIONS.flatMap(
  (s) =>
    s.rows
      .filter((r): r is SettingsMenuRow & { kind: 'tab' } => r.kind === 'tab')
      .map((r) => ({ id: r.id, label: r.label }))
);

/** Workspace tools page — connect, disconnect, and reconnect Gmail, Slack, etc. */
export const SALES_REP_CONNECTED_APPS_PATH = '/settings/integrations';

export const SALES_REP_SETTINGS_LINKS: SettingsMenuRow[] = [
  {
    kind: 'link',
    href: SALES_REP_CONNECTED_APPS_PATH,
    label: 'Connected apps',
    icon: Plug,
    trailing: 'chevron',
  },
];

/** Settings tabs removed from the product UI for all roles. */
export const HIDDEN_SETTINGS_TABS: readonly TabId[] = ['appearance', 'assistant', 'privacy'];

/** Settings tabs hidden for sales reps (team-only or admin-style preferences). */
export const SALES_REP_HIDDEN_SETTINGS_TABS: readonly TabId[] = ['team', 'admin'];

export function isSettingsTabVisibleForRole(
  tabId: TabId,
  role: string | null | undefined,
): boolean {
  if (HIDDEN_SETTINGS_TABS.includes(tabId)) return false;
  if (tabId === 'admin') return isOwnerRole(role);
  if (role === 'salesrep') {
    return !SALES_REP_HIDDEN_SETTINGS_TABS.includes(tabId);
  }
  return true;
}

export function filterSettingsMenuSectionsForRole(
  sections: SettingsMenuSection[],
  role: string | null | undefined,
): SettingsMenuSection[] {
  const filtered = sections
    .map((section) => ({
      ...section,
      rows: section.rows.filter(
        (row) => row.kind !== 'tab' || isSettingsTabVisibleForRole(row.id, role),
      ),
    }))
    .filter((section) => section.rows.length > 0);

  if (role !== 'salesrep' || filtered.length === 0) {
    return filtered;
  }

  const [first, ...rest] = filtered;
  return [
    {
      ...first,
      rows: [...first.rows, ...SALES_REP_SETTINGS_LINKS],
    },
    ...rest,
  ];
}

/** Tabs addressable via `?tab=` (includes items not listed in the settings sidebar). */
const VALID_SETTINGS_TAB_QUERY: TabId[] = [
  'profile',
  'security',
  'team',
  'pricing',
  'help',
  'appearance',
  'assistant',
  'privacy',
  'admin',
];

const REMOVED_SETTINGS_TAB_QUERY = new Set([
  'audit',
  'integrations',
  'notifications',
  'appearance',
  'assistant',
  'privacy',
]);

/** Map query param to a valid tab; legacy / removed tabs → profile. */
export function normalizeSettingsTabQuery(tab: string | null | undefined): TabId {
  const v = tab?.trim() || 'profile';
  if (REMOVED_SETTINGS_TAB_QUERY.has(v)) return 'profile';
  if (VALID_SETTINGS_TAB_QUERY.includes(v as TabId)) return v as TabId;
  return 'profile';
}
