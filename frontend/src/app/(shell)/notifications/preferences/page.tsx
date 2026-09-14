'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { NotificationsSection, useToast, Toast } from '@/app/(shell)/settings/settings-sections';
import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import {
  fetchSettingsAdmin,
  ownerSettingsAdminQueryKey,
  type SettingsAdminPayload,
} from '@/features/owner-portfolio/settings-admin/api';
import { NotificationsTab } from '@/features/owner-portfolio/settings-admin/notifications/NotificationsTab';
import { SettingsToast, useSettingsToast } from '@/features/owner-portfolio/settings-admin/shared';

function OwnerNotificationPreferences() {
  const qc = useQueryClient();
  const { toast, show } = useSettingsToast();
  const { activeId } = useOwnerActiveBranch();
  const settingsKey = [...ownerSettingsAdminQueryKey, activeId ?? 'none'] as const;
  const query = useQuery({
    queryKey: settingsKey,
    queryFn: async () => {
      const res = await fetchSettingsAdmin();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load notification settings');
      return res.data;
    },
  });

  const applyPayload = (data: SettingsAdminPayload, message: string) => {
    qc.setQueryData(settingsKey, data);
    show(message);
  };

  return (
    <div className="space-y-6">
      {query.isLoading && !query.data ? (
        <p className="text-sm text-muted-foreground">Loading notification settings…</p>
      ) : query.error || !query.data ? (
        <p className="text-sm text-muted-foreground">
          Could not load notification settings. Refresh and try again.
        </p>
      ) : (
        <NotificationsTab data={query.data.notifications} onApplied={applyPayload} />
      )}
      <SettingsToast toast={toast} />
    </div>
  );
}

export default function NotificationPreferencesPage() {
  const { toast, show: showToast } = useToast();
  const role = useAuthStore((s) => s.role);
  const owner = isOwnerRole(role);

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'space-y-6')}>
            <Link
              href="/notifications"
              className="inline-flex w-fit items-center gap-2 text-[13px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Back to notifications
            </Link>
            {owner ? (
              <OwnerNotificationPreferences />
            ) : (
              <>
                <NotificationsSection showToast={showToast} />
                <Toast toast={toast} />
              </>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
