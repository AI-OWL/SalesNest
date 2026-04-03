'use client';

import { useParams, useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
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
      <div className="min-h-screen w-full bg-background">
        <ReportCard
          sessionId={sessionId}
          onRestart={() => router.push('/training')}
          onGoHome={() => router.push('/sessions')}
        />
      </div>
    </ProtectedRoute>
  );
}
