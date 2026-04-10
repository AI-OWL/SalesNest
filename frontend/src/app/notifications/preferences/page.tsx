'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { NotificationsSection, useToast, Toast } from '@/app/settings/settings-sections';

export default function NotificationPreferencesPage() {
  const { toast, show: showToast } = useToast();

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto max-w-[1280px] space-y-6 px-8 py-8">
          <Link
            href="/notifications"
            className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            Back to notifications
          </Link>
          <NotificationsSection showToast={showToast} />
          <Toast toast={toast} />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
