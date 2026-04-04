'use client';

import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { ReportCard } from '@/components/post-call/ReportCard';
import { Button } from '@/components/ui/button';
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
        <div className="mx-auto w-full max-w-7xl space-y-6 bg-background p-6 lg:px-8">
          <nav className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-4" aria-label="Report navigation">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-2 text-muted-foreground hover:text-foreground"
              onClick={() => router.push('/sessions')}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Back to Sessions
            </Button>
            <span className="hidden h-4 w-px bg-border sm:inline" aria-hidden />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => router.push('/training')}
            >
              Training Hub
            </Button>
          </nav>

          <ReportCard
            sessionId={sessionId}
            onRestart={() => router.push('/training')}
            onGoHome={() => router.push('/sessions')}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
