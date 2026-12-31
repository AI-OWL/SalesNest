'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CALL_TYPES } from '@/features/admin-portal/callTypes';
import { BarChart3, FileText } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { PersonaStudio } from '@/features/practice-personas/PersonaStudio';
import { trainingPracticeHistoryPaths } from '@/features/training/trainingPracticeHistoryConfig';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { CoachingHeader } from '@/features/call-review/ui';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { QUIET_BTN } from '@/components/overview/huddleUi';
import { useAuthRole, useAuthRoleReady } from '@/lib/auth/useAuthRole';

function PracticePersonas({ role }: { role: string }) {
  const params = useSearchParams();
  const raw = params.get('type');
  const initialCallType = CALL_TYPES.some((t) => t.id === raw) ? raw : null;
  return (
    <PersonaStudio
      initialCallType={initialCallType}
      historyHref={role === 'admin' ? '/admin/roleplay/history' : '/training/history'}
      isAdmin={role === 'admin'}
    />
  );
}

export default function PracticeHubPage() {
  const router = useRouter();
  const { initialized: authInitialized } = useAuthStore();
  const role = useAuthRole();
  const roleReady = useAuthRoleReady();

  useEffect(() => {
    if (!roleReady || !role) return;
    if (role !== 'salesrep' && role !== 'admin') router.replace(defaultAppHomeForRole(role));
  }, [role, roleReady, router]);

  const analyticsHref = trainingPracticeHistoryPaths(role === 'admin' ? 'admin' : 'rep').analyticsHref;

  if (!authInitialized || !roleReady || !role || (role !== 'salesrep' && role !== 'admin')) {
    return (
      <HatchLearnDashboardShell innerClassName="py-10">
        <RouteMorphLoading label="Loading Role Play & Practice" variant="embedded" />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="px-4 sm:px-7">
      <div className="sn-coaching w-full">
        <CoachingHeader
          title="Role Play & Practice"
          info={
            role === 'admin'
              ? 'Practice buyer personas by role and call type, or assign them to your team.'
              : 'Pick a buyer persona, start a call, and review how you did.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link href={analyticsHref} className={`${QUIET_BTN}`}>
                <BarChart3 className="size-4 shrink-0" aria-hidden />
                Analytics
              </Link>
              <Link href="/training/analyze" className={`${QUIET_BTN}`}>
                <FileText className="size-4 shrink-0" aria-hidden />
                Analyze a real call
              </Link>
            </div>
          }
        />
        <Suspense fallback={null}>
          <PracticePersonas role={role} />
        </Suspense>
      </div>
    </HatchLearnDashboardShell>
  );
}
