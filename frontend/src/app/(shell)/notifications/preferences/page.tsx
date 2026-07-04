'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { NotificationsSection, useToast, Toast } from '@/app/(shell)/settings/settings-sections';
import { cn } from '@/lib/utils';

export default function NotificationPreferencesPage() {
  const { toast, show: showToast } = useToast();

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'space-y-6')}>
            <Link
              href="/notifications"
              className="inline-flex w-fit items-center gap-2 text-[13px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:text-[color:var(--blue)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Back to notifications
            </Link>
            <NotificationsSection showToast={showToast} />
            <Toast toast={toast} />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
