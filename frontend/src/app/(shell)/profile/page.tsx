'use client';

import { useAuthStore } from '@/store/authStore';
import { AdminOwnerProfilePage } from '@/features/profile/AdminOwnerProfilePage';
import { SalesRepProfilePage } from '@/features/profile/SalesRepProfilePage';
import { isWorkspaceOperator } from '@/lib/profile/workspaceProfileRoles';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function ProfilePage() {
  const role = useAuthStore((s) => s.role);

  if (!role) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[40vh] items-center justify-center bg-[color:var(--bg)] px-6">
            <RouteMorphLoading label="Loading profile" variant="embedded" />
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (isWorkspaceOperator(role)) {
    return <AdminOwnerProfilePage />;
  }

  return <SalesRepProfilePage />;
}
