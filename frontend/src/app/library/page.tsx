'use client';

import { ModuleLibraryPage } from '@/features/module-library/ModuleLibraryPage';
import { SalesRepLibraryPage } from '@/features/module-library/SalesRepLibraryPage';
import { useAuthStore } from '@/store/authStore';

export default function LibraryPage() {
  const role = useAuthStore((s) => s.role);
  if (role === 'salesrep') {
    return <SalesRepLibraryPage />;
  }
  return <ModuleLibraryPage />;
}
