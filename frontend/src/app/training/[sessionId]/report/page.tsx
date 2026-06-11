'use client';

import { useParams, useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { ReportCard } from '@/components/post-call/ReportCard';
import '@/components/post-call/post-call.css';

/**
 * Historical report card only (no transition / feedback).
 * Linked from Sessions list and shareable URL.
 */
export default function TrainingSessionReportPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = params.sessionId as string;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto w-full max-w-[1400px] space-y-6 p-6 not-italic font-sans lg:p-8">
          <ReportCard
            sessionId={sessionId}
            wideLayout
            onRestart={() => router.push('/training#training-hub-practice')}
            onGoHome={() => router.push('/team')}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
