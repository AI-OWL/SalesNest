'use client';

/**
 * Settings deep-link route: opens the global settings modal and shows a minimal placeholder in main.
 */

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { normalizeSettingsTabQuery } from '@/components/settings/settings-menu-config';
import { useSettingsModalStore } from '@/store/settingsModalStore';

function SettingsDeepLinkBridge() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchTab = searchParams.get('tab');

  useEffect(() => {
    if (searchTab === 'audit' || searchTab === 'integrations') {
      router.replace('/settings?tab=profile', { scroll: false });
      return;
    }
    const t = normalizeSettingsTabQuery(searchTab);
    useSettingsModalStore.getState().openModal(t);
  }, [searchTab, router]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center text-muted-foreground text-sm">
      <Loader2 className="h-8 w-8 animate-spin text-primary opacity-80" aria-hidden />
      <p>Opening settings…</p>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center py-24">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          }
        >
          <SettingsDeepLinkBridge />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}
