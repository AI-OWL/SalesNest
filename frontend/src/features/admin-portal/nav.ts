import {
  BarChart3, BookOpen, Briefcase, Cable, KeyRound, UserCheck, Bot, Calendar, Compass, Copy, Database, DoorClosed, Flame, Headset, History, House,
  Languages, LayoutGrid, ListChecks, LibraryBig, Lock, MessagesSquare, Package, PhoneCall, Plug, RefreshCw, Route, Settings,
  ShieldCheck, SlidersHorizontal, Snowflake, Sparkles, Target, UserRound, Users, UsersRound, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react';
import { CALL_TYPES, type CallType } from './callTypes';

/** `group` is a section label in the side panel; `parent` nests the link under an expandable row. */
export type NavLink = { label: string; href: string; group?: string; icon?: LucideIcon; parent?: string };
/** `intro` describes a tabbed section, whose title stays the same on every tab. */
export type NavModule = { id: string; label: string; icon: LucideIcon; links: NavLink[]; intro?: string; legacy?: RegExp; tour?: string; hidden?: boolean; also?: Record<string, string> };

const href = (base: string, slug: string) => (slug.startsWith('/') ? slug : `/admin/${base}${slug && `/${slug}`}`);
const links = (base: string, rows: [string, string][]): NavLink[] => rows.map(([slug, label]) => ({ label, href: href(base, slug) }));
const panel = (base: string, group: string, rows: [string, string, LucideIcon, string?][]): NavLink[] =>
  rows.map(([slug, label, icon, parent]) => ({ label, href: href(base, slug), group, icon, parent }));

export const PARENT_ICONS: Record<string, LucideIcon> = { 'Call Types': PhoneCall, 'Real Calls': Headset };
const CALL_ICONS: Record<CallType['id'], LucideIcon> = {
  cold_call: Snowflake, check_in: MessagesSquare, renewal: RefreshCw, gatekeeper: DoorClosed, warm_call: Flame, discovery: Compass, focus: Target,
};

export const ADMIN_NAV: NavModule[] = [
  // Each module opens on its first link.
  {
    id: 'overview',
    intro: 'How your team is doing and where to step in next.',
    label: 'Overview',
    icon: House,
    tour: 'nav-home',
    legacy: /^\/(workspace|dashboard|home|notifications|hatch\/admin)\/?$/,
    links: links('overview', [['', 'Overview'], ['coaching', 'Coaching Moments'], ['assignments', 'Assignments']]),
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    icon: LibraryBig,
    intro: 'Upload your playbooks, connect your tools, and set the standards Kota and your buyer bots work from.',
    tour: 'nav-company-dna',
    legacy: /^\/(companydna|company-dna|hatch\/(admin\/(company|product)|company-research))/,
    links: links('knowledge', [['', 'Connectors'], ['documents', 'Documents'], ['guidelines', 'Bot Guidelines'], ['scorecards', 'Scorecards'], ['activity', 'Recent Changes']]),
  },
  {
    id: 'analytics',
    intro: 'See how practice, real calls, and courses connect to results.',
    label: 'Analytics',
    icon: BarChart3,
    tour: 'nav-analytics',
    legacy: /^\/(analytics|reports)/,
    links: links('analytics', [['', 'Analytics'], ['reports', 'Report Builder'], ['performance', 'Performance']]),
  },
  {
    id: 'teams',
    intro: 'Manage your reps, organize teams, and control who sees what.',
    label: 'Team Members',
    icon: Users,
    tour: 'nav-team',
    legacy: /^\/(teams?|my-teams|sessions|hatch\/(admin\/(team|invite|progress)|team-progress))(\/|$)/,
    links: links('teams', [['', 'Members'], ['/admin/teams?tab=rankings', 'Team Performance'], ['/admin/teams?tab=teams', 'Teams'], ['invites', 'Invites'], ['visibility', 'Data Visibility']]),
  },
  {
    id: 'bots',
    label: 'Buyer Bots',
    icon: Bot,
    legacy: /^\/(training|practice|ai-practice|hatch\/(learn|admin\/(training|practice)|training-hub))/,
    links: [
      ...panel('roleplay', 'Practice', [
        ['practice', 'All Bots', LayoutGrid],
        ...CALL_TYPES.map((t): [string, string, LucideIcon, string] => [t.slug, t.label, CALL_ICONS[t.id], 'Call Types']),
      ]),
      ...panel('roleplay', 'Build', [
        ['', 'Bot Builder', Wrench],
        ['variations', 'Variations', Copy],
        ['packs', 'Practice Packs', Package],
      ]),
      ...panel('roleplay', 'Configure', [
        ['guidelines', 'Guidelines', ListChecks],
        ['advanced', 'Advanced Modes', UsersRound],
        ['privacy', 'Bot Privacy', Lock],
        ['languages', 'Languages', Languages],
      ]),
    ],
  },
  {
    id: 'history',
    intro: 'Review practice and customer calls, and save the ones worth revisiting.',
    label: 'Call History',
    icon: History,
    legacy: /^\/home\/call-insights/,
    also: { '/admin/calls/upload': '/admin/calls' },
    links: links('calls', [['/admin/roleplay/history', 'Simulated Calls'], ['', 'Real Calls'], ['scored', 'Scored Calls'], ['playlists', 'Playlists']]),
  },
  {
    id: 'courses',
    label: 'Courses',
    icon: BookOpen,
    tour: 'nav-library',
    legacy: /^\/(library|lab|hatch\/admin\/(course|curriculum|preview))/,
    links: links('roleplay', [['courses', 'Courses']]),
  },
  {
    id: 'calendar',
    intro: 'Prepare for upcoming meetings and catch deals at risk.',
    label: 'Calendar & Prep',
    icon: Calendar,
    legacy: /^\/(home\/deal-risk|deals)/,
    links: links('calendar', [['', 'Upcoming Meetings'], ['briefs', 'Pre-Call Briefs'], ['/admin/calls/deal-risk', 'Deal Risk Brief']]),
  },
  {
    id: 'deals',
    intro: 'Coach live deals with Kota and approve what goes to buyers and your CRM.',
    label: 'Deals',
    icon: Briefcase,
    links: links('deals', [['', 'Pipeline'], ['review', 'Review Queue'], ['meetings', 'Meeting Briefs'], ['collateral', 'Collateral']]),
  },
  {
    id: 'kota',
    intro: 'Ask about your team, draft training, and automate recurring check-ins.',
    label: 'Kota AI',
    icon: Sparkles,
    links: links('kota', [['', 'Ask Anything'], ['create', 'Creation Assist'], ['shared', 'Shared Chats'], ['automations', 'Automations']]),
  },
  {
    // Opened from the settings icon, so it stays out of the sidebar list.
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    hidden: true,
    legacy: /^\/(settings|billing|profile|hatch\/admin\/(settings|crm-enrichment))/,
    links: [
      ...panel('settings', 'Workspace', [
        ['', 'Workspace Settings', Settings],
        ['integrations', 'Integrations', Plug],
        ['connections', 'Connected Tools', Cable],
        ['mcp', 'MCP Access', KeyRound],
        ['hiring', 'Hiring Assessments', UserCheck],
        ['routing', 'Routing', Route, 'Real Calls'],
        ['privacy', 'Privacy', ShieldCheck, 'Real Calls'],
        ['triggers', 'Drill Triggers', Zap, 'Real Calls'],
        ['crm', 'CRM Auto-Fill', Database, 'Real Calls'],
        ['roleplay', 'Buyer Bot Settings', Bot],
      ]),
      ...panel('settings', 'Account', [
        ['account', 'Account Settings', SlidersHorizontal],
        ['profile', 'Profile', UserRound],
      ]),
    ],
  },
];

export const moduleHome = (m: NavModule) => m.links[0].href;

/** Up to five pages are tabs on the page; longer lists get their own panel beside the sidebar. */
export const hasSubNav = (m: NavModule) => m.links.length > 5;

/** True when the current page sits under a section title with tabs below it. */
export const hasTabs = (m: NavModule) => m.links.length > 1 && !hasSubNav(m);

/** `search` picks between links that share a path and differ only by query. */
export function findNav(pathname: string, search = ''): { module: NavModule; link?: NavLink } | null {
  const path = pathname.replace(/\/+$/, '');
  const now = new URLSearchParams(search);
  for (const m of ADMIN_NAV) {
    const here = m.links.filter((l) => l.href.split('?')[0] === (m.also?.[path] ?? path));
    const link = here.find((l) => {
      const want = [...new URLSearchParams(l.href.split('?')[1])];
      return want.length > 0 && want.every(([k, v]) => now.get(k) === v);
    }) ?? here[0];
    if (link) return { module: m, link };
  }
  const m = ADMIN_NAV.find((x) => x.legacy?.test(path));
  return m ? { module: m } : null;
}
