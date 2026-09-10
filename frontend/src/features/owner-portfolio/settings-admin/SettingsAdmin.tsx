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
import { SettingsToast, useSettingsToast } from './shared';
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
  const issues = data.integrations.integrations.filter(
    (i) => i.connection_status === 'connected_issues' || i.connection_status === 'disconnected',
  ).length;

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
          kpi.kind === 'users' ? 'Users' : kpi.kind === 'stores' ? 'Stores' : 'CRM connections'
        }
        subtitle={data.group_name}
        items={
          kpi.kind === 'users'
            ? data.users.users.map((u) => ({
                id: u.id,
                title: u.name,
                detail: `${u.email} · ${u.role}`,
                trailing: String(u.status),
              }))
            : kpi.kind === 'stores'
              ? data.stores.stores.map((s) => ({
                  id: s.id,
                  title: s.name,
                  detail: [s.city, s.region_name].filter(Boolean).join(' · ') || s.status,
                  trailing: String(s.status),
                }))
              : data.integrations.integrations
                  .filter(
                    (i) =>
                      i.connection_status === 'connected_issues' ||
                      i.connection_status === 'disconnected',
                  )
                  .map((i) => ({
                    id: i.id,
                    title: i.display_name,
                    detail: i.last_sync_label,
                    trailing: String(i.connection_status),
                  }))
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
