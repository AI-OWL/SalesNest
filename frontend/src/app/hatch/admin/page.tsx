'use client';

import dynamic from 'next/dynamic';
import { HatchAdminPageSkeleton } from '@/components/hatch/HatchAdminPageSkeleton';

const HatchDashboard = dynamic(
  () => import('@/features/hatch-admin/components/HatchDashboard'),
  { loading: () => <HatchAdminPageSkeleton label="Loading dashboard" /> },
);

export default function HatchAdminDashboardPage() {
  return <HatchDashboard />;
}
