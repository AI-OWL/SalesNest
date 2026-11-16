'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ViewMotion, A_BODY } from '@/components/analytics/analyticsUi';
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
import { OwnerBranchGate, useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import { SettingsToast, useSettingsToast } from './shared';
import { UsersRolesTab } from './users/UsersRolesTab';
import { StoresTab } from './stores/StoresTab';
import { NotificationsTab } from './notifications/NotificationsTab';
import { IntegrationsTab } from './integrations/IntegrationsTab';

type AdminSection = 'users' | 'stores' | 'notifications' | 'integrations';

const ADMIN_SECTIONS: readonly AdminSection[] = [
  'users',
  'stores',
  'notifications',
  'integrations',
];

export function parseAdminSection(raw: string | null | undefined): AdminSection {
  if (raw && (ADMIN_SECTIONS as readonly string[]).includes(raw)) return raw as AdminSection;
  return 'users';
}

export function SettingsAdmin({
  embedded = false,
  section,
}: {
  embedded?: boolean;
  section?: string | null;
}) {
  return (
    <OwnerBranchGate>
      <SettingsAdminBody embedded={embedded} section={section} />
    </OwnerBranchGate>
  );
}

function SettingsAdminBody({
  embedded = false,
  section,
}: {
  embedded?: boolean;
  section?: string | null;
}) {
  const qc = useQueryClient();
  const { toast, show } = useSettingsToast();
  const { activeId } = useOwnerActiveBranch();
  const settingsKey = [...ownerSettingsAdminQueryKey, activeId ?? 'none'] as const;
  const view = parseAdminSection(section);

  const query = useQuery({
    queryKey: settingsKey,
    enabled: Boolean(activeId),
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

  if ((query.isPending || query.isFetching) && !query.data) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Operations"
        title="Settings & admin"
        subtitle="Loading workspace settings…"
        kpiCount={3}
        showTabs={false}
      />
    );
  }

  if (query.error) {
    return (
      <div
        className={cn(
          !embedded && ENTERPRISE_MAIN_SCROLL_CLASS,
          !embedded && ENTERPRISE_PAGE_TYPOGRAPHY,
        )}
      >
        <p className={A_BODY}>Could not load settings. Refresh and try again.</p>
      </div>
    );
  }

  if (!query.data) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Operations"
        title="Settings & admin"
        subtitle="Loading workspace settings…"
        kpiCount={3}
        showTabs={false}
      />
    );
  }

  const data = query.data;

  const panel =
    view === 'users' ? (
      <UsersRolesTab data={data.users} onApplied={applyPayload} />
    ) : view === 'stores' ? (
      <StoresTab data={data.stores} onApplied={applyPayload} />
    ) : view === 'notifications' ? (
      <NotificationsTab hideTitle data={data.notifications} onApplied={applyPayload} />
    ) : (
      <IntegrationsTab data={data.integrations} onApplied={applyPayload} />
    );

  return (
    <div
      className={cn(
        !embedded && ENTERPRISE_MAIN_SCROLL_CLASS,
        !embedded && ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      <ViewMotion>
        {!embedded ? (
          <OwnerPageHeader
            eyebrow="Settings"
            title="Settings"
            subtitle={`Access, stores, alerts, and CRM for ${data.group_name}.`}
          />
        ) : null}
        <div className={embedded ? undefined : 'mt-5'}>{panel}</div>
      </ViewMotion>
      <SettingsToast toast={toast} />
    </div>
  );
}
