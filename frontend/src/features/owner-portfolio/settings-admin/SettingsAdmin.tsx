'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, PlugZap, Settings, Users } from 'lucide-react';
import {
  A_BODY,
  ViewMotion,
} from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import {
  fetchSettingsAdmin,
  ownerSettingsAdminQueryKey,
  type SettingsAdminPayload,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { CONNECTION_META, SettingsToast, useSettingsToast } from './shared';
import { UsersRolesTab } from './users/UsersRolesTab';
import { StoresTab } from './stores/StoresTab';
import { NotificationsTab } from './notifications/NotificationsTab';
import { IntegrationsTab } from './integrations/IntegrationsTab';

type TabId = 'users' | 'stores' | 'notifications' | 'integrations';

const TABS: { id: TabId; label: string }[] = [
  { id: 'users', label: 'Users & Roles' },
  { id: 'stores', label: 'Store / Branch Management' },
  { id: 'notifications', label: 'Notifications Preferences' },
  { id: 'integrations', label: 'CRM & Integrations' },
];

export function SettingsAdmin({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<TabId>('users');
  const kpi = useOwnerKpiDrawer<'users' | 'stores' | 'crm'>();
  const qc = useQueryClient();
  const { toast, show } = useSettingsToast();
  const { activeId } = useOwnerActiveBranch();
  const settingsKey = [...ownerSettingsAdminQueryKey, activeId ?? 'none'] as const;

  const query = useQuery({
    queryKey: settingsKey,
    queryFn: async () => {
      const res = await fetchSettingsAdmin();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load Settings & Admin');
      return res.data;
    },
  });

  const applyPayload = (data: SettingsAdminPayload, message: string) => {
    qc.setQueryData(settingsKey, data);
    show(message);
  };

  if (query.isLoading && !query.data) return null;

  if (query.error) {
    return (
      <div
        className={cn(
          !embedded && ENTERPRISE_MAIN_SCROLL_CLASS,
          !embedded && ENTERPRISE_PAGE_TYPOGRAPHY,
        )}
      >
        <p className={A_BODY}>
          Could not load Settings & Admin. Refresh once — if it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

  if (!query.data) return null;

  const data = query.data;
  const pending = data.users.summary.pending_invitations;
  const invited = data.users.users.filter((u) => u.status === 'invited' || u.invite_id);
  const unassigned = data.users.users.filter((u) => u.missing_store_assignment);
  const inactive = data.users.users.filter((u) => u.is_inactive_30d);
  const crmIssues = data.integrations.integrations.filter(
    (i) => i.connection_status === 'connected_issues' || i.connection_status === 'disconnected',
  );
  const issues = crmIssues.length;

  const body = (
    <ViewMotion>
      {!embedded ? (
        <OwnerPageHeader
          eyebrow="Settings & Admin"
          title="Settings & Admin"
          subtitle={`Users, stores, alerts, and CRM for ${data.group_name}.`}
          action={
            <div className="inline-flex items-center gap-2 rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
              <Settings className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              Configuration
            </div>
          }
        />
      ) : (
        <div className="mb-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
            Admin
          </h2>
          <p className="mt-1.5 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            {data.group_name} — manage access, stores, notifications, and CRM connections.
          </p>
        </div>
      )}

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Users',
                value: String(data.users.summary.total),
                caption: `${pending} pending invitations`,
                icon: Users,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => {
                  if (kpi.kind !== 'users') setTab('users');
                  kpi.toggle('users');
                },
                selected: kpi.kind === 'users',
              },
              {
                title: 'Stores',
                value: String(data.stores.stores.length),
                caption: `${data.stores.regions.length} regions`,
                icon: Building2,
                iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => {
                  if (kpi.kind !== 'stores') setTab('stores');
                  kpi.toggle('stores');
                },
                selected: kpi.kind === 'stores',
              },
              {
                title: 'CRM issues',
                value: String(issues),
                caption: 'Connections needing attention',
                icon: PlugZap,
                iconShell: issues > 0 ? WORKSPACE_KPI_ICON_SHELL.amber : WORKSPACE_KPI_ICON_SHELL.violet,
                valueClassName: issues > 0 ? 'text-[color:var(--a)]' : undefined,
                onClick: () => {
                  if (kpi.kind !== 'crm') setTab('integrations');
                  kpi.toggle('crm');
                },
                selected: kpi.kind === 'crm',
              },
            ]}
          />
        }
        tabs={
          <PageSectionTabBar
            tabs={TABS}
            active={tab}
            onChange={setTab}
            ariaLabel="Admin sections"
            className="overflow-x-auto"
          />
        }
      >
        {tab === 'users' ? <UsersRolesTab data={data.users} onApplied={applyPayload} /> : null}
        {tab === 'stores' ? <StoresTab data={data.stores} onApplied={applyPayload} /> : null}
        {tab === 'notifications' ? (
          <NotificationsTab data={data.notifications} onApplied={applyPayload} />
        ) : null}
        {tab === 'integrations' ? (
          <IntegrationsTab data={data.integrations} onApplied={applyPayload} />
        ) : null}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        title={
          kpi.kind === 'users'
            ? 'Access that needs an owner'
            : kpi.kind === 'stores'
              ? 'Stores by status'
              : 'CRM connections with issues'
        }
        subtitle={data.group_name}
        why={
          kpi.kind === 'users'
            ? 'Pending invites, missing store assignment, and 30-day inactivity are the people problems that block training. We do not dump the full directory here.'
            : kpi.kind === 'stores'
              ? 'Onboarding stores cannot take a full Hatch rollout until DNA and an admin exist. Archived stores should not still have active invites.'
              : 'Only unhealthy CRM links are listed. A disconnected feed means owner dashboards will miss that store’s inventory or traffic until it is fixed.'
        }
        stats={
          kpi.kind === 'users'
            ? [
                { label: 'Pending invites', value: String(pending) },
                { label: 'No store', value: String(unassigned.length) },
                { label: 'Inactive 30d', value: String(inactive.length) },
              ]
            : kpi.kind === 'stores'
              ? [
                  { label: 'Stores', value: String(data.stores.stores.length) },
                  { label: 'Regions', value: String(data.stores.regions.length) },
                  {
                    label: 'Onboarding',
                    value: String(data.stores.stores.filter((s) => s.status === 'onboarding').length),
                  },
                ]
              : [
                  { label: 'Issues', value: String(issues) },
                  {
                    label: 'Healthy',
                    value: String(
                      data.integrations.integrations.filter(
                        (i) => i.connection_status === 'connected_healthy',
                      ).length,
                    ),
                  },
                  { label: 'Connections', value: String(data.integrations.integrations.length) },
                ]
        }
        groups={
          kpi.kind === 'users'
            ? [
                {
                  title: 'Pending invitations',
                  count: invited.length,
                  items: invited.map((u) => ({
                    id: u.id,
                    title: u.name,
                    detail: `${u.email} · ${u.role}`,
                    trailing: 'Invited',
                  })),
                },
                {
                  title: 'Missing store assignment',
                  count: unassigned.length,
                  items: unassigned.map((u) => ({
                    id: `ua-${u.id}`,
                    title: u.name,
                    detail: u.email,
                    trailing: String(u.role),
                  })),
                },
                {
                  title: 'Inactive 30 days',
                  count: inactive.length,
                  items: inactive.map((u) => ({
                    id: `in-${u.id}`,
                    title: u.name,
                    detail: u.assigned_store_names.join(', ') || 'No store',
                    trailing: 'Inactive',
                  })),
                },
              ]
            : kpi.kind === 'stores'
              ? (['onboarding', 'active', 'archived'] as const).map((status) => {
                  const rows = data.stores.stores.filter((s) => s.status === status);
                  return {
                    title: status === 'onboarding' ? 'Onboarding' : status === 'active' ? 'Active' : 'Archived',
                    count: rows.length,
                    items: rows.map((s) => ({
                      id: s.id,
                      title: s.name,
                      detail: [s.city, s.region_name, s.assigned_admin_names[0] ?? 'No admin']
                        .filter(Boolean)
                        .join(' · '),
                      trailing: String(s.status),
                    })),
                  };
                })
              : undefined
        }
        items={
          kpi.kind === 'crm'
            ? crmIssues.map((i) => ({
                id: i.id,
                title: i.display_name,
                detail: i.last_sync_label,
                trailing:
                  CONNECTION_META[i.connection_status]?.label ?? String(i.connection_status),
              }))
            : undefined
        }
        empty={
          kpi.kind === 'users'
            ? 'No pending invites, assignment gaps, or 30-day inactive users.'
            : kpi.kind === 'stores'
              ? 'No stores on this owner yet.'
              : 'Every CRM connection is healthy.'
        }
        footer={
          kpi.kind === 'users'
            ? 'Next: revoke stale invites or assign a store on Users & Roles.'
            : kpi.kind === 'stores'
              ? 'Next: finish onboarding stores before you expect People Readiness to populate.'
              : 'Next: reconnect the feed on Integrations so store health is not flying blind.'
        }
      />
    </ViewMotion>
  );

  return (
    <div
      className={cn(
        !embedded && ENTERPRISE_MAIN_SCROLL_CLASS,
        !embedded && ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      {body}
      <SettingsToast toast={toast} />
    </div>
  );
}
