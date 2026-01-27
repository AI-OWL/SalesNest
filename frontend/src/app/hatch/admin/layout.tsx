'use client';

import { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchChecklistSidebar } from '@/features/hatch-admin/components/HatchChecklistSidebar';
import { useAuthStore } from '@/store/authStore';

interface HatchAdminLayoutProps {
  children: ReactNode;
}

export default function HatchAdminLayout({ children }: HatchAdminLayoutProps) {
  const router = useRouter();
  const { profile } = useAuthStore();

  // Role guard: only owner/admin can access
  useEffect(() => {
    if (profile && profile.role && !['owner', 'admin'].includes(profile.role)) {
      router.replace('/home');
    }
  }, [profile, router]);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          <div className="flex">
            {/* Persistent Checklist Sidebar */}
            <aside className="w-80 min-h-screen border-r border-border bg-card/50 p-6 sticky top-0">
              <HatchChecklistSidebar />
            </aside>

            {/* Main Content Area */}
            <main className="flex-1 p-8 max-w-4xl">
              {children}
            </main>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
