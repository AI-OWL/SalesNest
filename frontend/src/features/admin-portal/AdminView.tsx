'use client';

import type { ReactElement } from 'react';
import dynamic from 'next/dynamic';
import { Database } from 'lucide-react';
import { RevenueView } from '@/features/revenue/RevenueView';
import { needsMigration, useAdminContext } from './api';
import { CALL_TYPES } from './callTypes';
import { findNav } from './nav';
import { Card, Empty, Page, Skeleton } from './ui';

const loading = () => <Page title=""><Card><Skeleton rows={6} /></Card></Page>;
const kota = () => import('./KotaPages');
const overview = () => import('./OverviewPages');
const roleplay = () => import('./RoleplayPages');
const calls = () => import('./CallsPages');
const knowledge = () => import('./KnowledgePages');
const teams = () => import('./TeamsPages');
const analytics = () => import('./AnalyticsPages');

const Kota = dynamic(() => kota().then((m) => m.KotaPage), { loading });
const Automations = dynamic(() => kota().then((m) => m.AutomationsPage), { loading });
const Coaching = dynamic(() => overview().then((m) => m.CoachingPage), { loading });
const Assignments = dynamic(() => overview().then((m) => m.AssignmentsPage), { loading });
const Bots = dynamic(() => roleplay().then((m) => m.BotsPage), { loading });
const Variations = dynamic(() => roleplay().then((m) => m.VariationsPage), { loading });
const Advanced = dynamic(() => roleplay().then((m) => m.AdvancedPage), { loading });
const BotSettings = dynamic(() => roleplay().then((m) => m.BotSettingsPage), { loading });
const Guidelines = dynamic(() => import('./GuidelinesPage').then((m) => m.GuidelinesPage), { loading });
const BotPrivacy = dynamic(() => roleplay().then((m) => m.PrivacyPage), { loading });
const Packs = dynamic(() => roleplay().then((m) => m.PacksPage), { loading });
const Languages = dynamic(() => roleplay().then((m) => m.LanguagesPage), { loading });
const BuyerBots = dynamic(() => roleplay().then((m) => m.BuyerBotsPage), { loading });
const Playlists = dynamic(() => import('./PlaylistsPage').then((m) => m.PlaylistsPage), { loading });
const Calendar = dynamic(() => calls().then((m) => m.CalendarPage), { loading });
const Briefs = dynamic(() => calls().then((m) => m.BriefsPage), { loading });
const Scorecards = dynamic(() => knowledge().then((m) => m.ScorecardsPage), { loading });
const Connectors = dynamic(() => import('./ConnectorsPage').then((m) => m.ConnectorsPage), { loading });
const Documents = dynamic(() => import('./ConnectorsPage').then((m) => m.DocumentsPage), { loading });
const Activity = dynamic(() => knowledge().then((m) => m.ActivityPage), { loading });
const Visibility = dynamic(() => teams().then((m) => m.VisibilityPage), { loading });
const Workspace = dynamic(() => teams().then((m) => m.WorkspaceSettingsPage), { loading });
const Routing = dynamic(() => teams().then((m) => m.RoutingPage), { loading });
const CallPrivacy = dynamic(() => teams().then((m) => m.CallPrivacyPage), { loading });
const Triggers = dynamic(() => teams().then((m) => m.TriggersPage), { loading });
const CrmRules = dynamic(() => teams().then((m) => m.CrmRulesPage), { loading });
const Reports = dynamic(() => analytics().then((m) => m.ReportsPage), { loading });

const VIEWS: Record<string, ReactElement> = {
  'analytics/performance': <RevenueView view="overview" />,
  'calls/scored': <RevenueView view="calls" />,
  'deals': <RevenueView view="deals" />,
  'deals/review': <RevenueView view="review-queue" />,
  'deals/meetings': <RevenueView view="meetings" />,
  'deals/collateral': <RevenueView view="collateral" />,
  'settings/connections': <RevenueView view="integrations" />,
  'settings/mcp': <RevenueView view="mcp" />,
  'settings/hiring': <RevenueView view="hiring" />,
  kota: <Kota view="ask" />,
  'kota/create': <Kota view="create" />,
  'kota/shared': <Kota view="shared" />,
  'kota/automations': <Automations />,
  'overview/coaching': <Coaching />,
  'overview/assignments': <Assignments />,
  roleplay: <Bots />,
  'roleplay/variations': <Variations />,
  'roleplay/guidelines': <Guidelines />,
  'roleplay/advanced': <Advanced />,
  'roleplay/privacy': <BotPrivacy />,
  'roleplay/packs': <Packs />,
  'roleplay/languages': <Languages />,
  ...Object.fromEntries(CALL_TYPES.map((t) => [`roleplay/${t.slug}`, <BuyerBots key={t.slug} slug={t.slug} />])),
  'calls/playlists': <Playlists />,
  calendar: <Calendar />,
  'calendar/briefs': <Briefs />,
  knowledge: <Connectors />,
  'knowledge/documents': <Documents />,
  'knowledge/guidelines': <Guidelines />,
  'knowledge/scorecards': <Scorecards />,
  'knowledge/activity': <Activity />,
  'teams/visibility': <Visibility />,
  'analytics/reports': <Reports />,
  settings: <Workspace />,
  'settings/routing': <Routing />,
  'settings/privacy': <CallPrivacy />,
  'settings/triggers': <Triggers />,
  'settings/crm': <CrmRules />,
  'settings/roleplay': <BotSettings />,
};

/** Where to send admins while the database migration is pending. */
const BEFORE: Record<string, string> = {
  overview: '/admin/overview',
  bots: '/admin/roleplay/practice',
  history: '/admin/roleplay/history',
  calendar: '/admin/settings/integrations',
  knowledge: '/admin/settings/integrations',
  teams: '/admin/teams',
  analytics: '/admin/analytics',
  settings: '/admin/settings/account',
};

export function AdminView({ path }: { path: string }) {
  const ctx = useAdminContext();
  // Buyer Bots pages still have the workspace's practice buyers.
  if (needsMigration(ctx.error) && !CALL_TYPES.some((t) => path === `roleplay/${t.slug}`)) {
    const nav = findNav(`/admin/${path}`);
    return (
      <Page title={nav?.link?.label ?? 'Admin'}>
        <Card>
          <Empty icon={Database} title="This page isn’t set up yet" text="The admin portal database migration needs to be applied first. Your existing pages are still available."
            action={{ label: 'Open the previous page', href: BEFORE[nav?.module.id ?? ''] ?? BEFORE.overview }} />
        </Card>
      </Page>
    );
  }
  return VIEWS[path] ?? null;
}
