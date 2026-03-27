import type { LucideIcon } from 'lucide-react';
import {
  User,
  Shield,
  Users,
  Bell,
  Palette,
  Bot,
  Lock,
  FileText,
  Plug,
  HelpCircle,
  LogOut,
  CircleArrowUp,
} from 'lucide-react';

export type TabId =
  | 'profile'
  | 'security'
  | 'team'
  | 'notifications'
  | 'appearance'
  | 'assistant'
  | 'privacy'
  | 'audit'
  | 'integrations'
  | 'help';

export type SettingsMenuRow =
  | { kind: 'tab'; id: TabId; label: string; icon: LucideIcon; badge?: string | null }
  | { kind: 'link'; href: string; label: string; icon: LucideIcon; trailing?: 'chevron' }
  | { kind: 'signout'; label: string; icon: LucideIcon };

export interface SettingsMenuSection {
  rows: SettingsMenuRow[];
}

export const SETTINGS_MENU_SECTIONS: SettingsMenuSection[] = [
  {
    rows: [
      { kind: 'tab', id: 'profile', label: 'My profile', icon: User },
      { kind: 'tab', id: 'security', label: 'Account & security', icon: Shield },
      { kind: 'tab', id: 'team', label: 'Team & invites', icon: Users, badge: 'NEW' },
      { kind: 'tab', id: 'notifications', label: 'Notifications', icon: Bell },
      { kind: 'tab', id: 'appearance', label: 'Appearance', icon: Palette },
    ],
  },
  {
    rows: [
      { kind: 'tab', id: 'assistant', label: 'AI assistant', icon: Bot },
      { kind: 'tab', id: 'privacy', label: 'Privacy & data', icon: Lock },
      { kind: 'tab', id: 'audit', label: 'Audit logs', icon: FileText },
      { kind: 'tab', id: 'integrations', label: 'Integrations', icon: Plug },
      { kind: 'link', href: '/pricing', label: 'Upgrade plan', icon: CircleArrowUp },
    ],
  },
  {
    rows: [{ kind: 'tab', id: 'help', label: 'Get help', icon: HelpCircle }],
  },
  {
    rows: [{ kind: 'signout', label: 'Log out', icon: LogOut }],
  },
];

export const MOBILE_SETTINGS_TABS: { id: TabId; label: string }[] = SETTINGS_MENU_SECTIONS.flatMap(
  (s) =>
    s.rows
      .filter((r): r is SettingsMenuRow & { kind: 'tab' } => r.kind === 'tab')
      .map((r) => ({ id: r.id, label: r.label }))
);
