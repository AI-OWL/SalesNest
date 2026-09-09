'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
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

function SettingsSkeleton({ embedded }: { embedded?: boolean }) {
  return (
    <div
      className={cn(
        !embedded && ENTERPRISE_MAIN_SCROLL_CLASS,
        !embedded && ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      {!embedded ? (
        <>
          <div className="mb-2 h-3 w-44 animate-pulse rounded bg-[color:var(--s3)]" />
          <div className="mb-6 h-8 w-64 animate-pulse rounded bg-[color:var(--s3)]" />
        </>
      ) : (
        <div className="mb-4 h-5 w-40 animate-pulse rounded bg-[color:var(--s3)]" />
      )}
      <div className="h-11 animate-pulse rounded-xl bg-[color:var(--s3)]" />
      <div className="mt-4 h-16 animate-pulse rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s3)]" />
      <div className="mt-4 h-64 animate-pulse rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s3)]" />
    </div>
  );
}

/**
 * Settings & Admin — conventional, confirmation-driven configuration.
 * Deliberately quiet: no charts, heatmaps, or agentic suggestion language.
 */
export function SettingsAdmin({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<TabId>('users');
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

  if (query.isLoading) return <SettingsSkeleton embedded={embedded} />;

  if (query.error || !query.data) {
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

  const data = query.data;
  const pending = data.users.summary.pending_invitations;
  const issues = data.integrations.integrations.filter(
    (i) => i.connection_status === 'connected_issues' || i.connection_status === 'disconnected',
  ).length;

  const body = (
    <ViewMotion>
      {!embedded ? (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Owner · Settings & Admin
          </p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[32px]">
                Settings & Admin
              </h1>
              <p className="mt-1 max-w-2xl text-[14px] text-[color:var(--t2)]">
                {data.group_name} — manage access, stores, notifications, and CRM connections.
                Changes save with a clear confirmation.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
              <Settings className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              Configuration
            </div>
          </div>
        </>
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

      <div
        role="tablist"
        aria-label="Admin sections"
        className={cn(
          'flex flex-wrap gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1',
          embedded ? 'mt-4' : 'mt-5',
        )}
      >
        {TABS.map((t) => {
          const badge = t.id === 'users' ? pending : t.id === 'integrations' ? issues : 0;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors',
                tab === t.id
                  ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {t.label}
              {badge > 0 ? (
                <span className="rounded-full bg-[color:var(--blue)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                  {badge > 99 ? '99+' : badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-4" role="tabpanel">
        {tab === 'users' ? <UsersRolesTab data={data.users} onApplied={applyPayload} /> : null}
        {tab === 'stores' ? <StoresTab data={data.stores} onApplied={applyPayload} /> : null}
        {tab === 'notifications' ? (
          <NotificationsTab data={data.notifications} onApplied={applyPayload} />
        ) : null}
        {tab === 'integrations' ? (
          <IntegrationsTab data={data.integrations} onApplied={applyPayload} />
        ) : null}
      </div>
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
