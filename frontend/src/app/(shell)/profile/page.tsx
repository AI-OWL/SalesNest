'use client';

import { useAuthStore } from '@/store/authStore';
import { AdminOwnerProfilePage } from '@/features/profile/AdminOwnerProfilePage';
import { SalesRepProfilePage } from '@/features/profile/SalesRepProfilePage';
import { isWorkspaceOperator } from '@/lib/profile/workspaceProfileRoles';
export default function ProfilePage() {
  const role = useAuthStore((s) => s.role);

  if (!role) {
    return <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-busy="true" />;
  }

  if (isWorkspaceOperator(role)) {
    return <AdminOwnerProfilePage />;
  }

  return <SalesRepProfilePage />;
}
