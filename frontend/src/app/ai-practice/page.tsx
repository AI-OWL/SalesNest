'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { PlaygroundView } from '@/features/playground/components';

export default function AIPracticePage() {
  const router = useRouter();

  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
        </div>
      }
    >
      <ProtectedRoute>
        <AppShell>
          <div className="flex-1 overflow-y-auto px-8 py-8 font-sans not-italic">
            <div className="max-w-6xl mx-auto space-y-8">
              <div className="flex items-center gap-4">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => router.push('/training')}
                  className="rounded-full w-12 h-12 bg-primary hover:bg-primary-hover text-white shrink-0"
                >
                  <ArrowLeft className="w-6 h-6" />
                </Button>

                <div className="min-w-0">
                  <h1 className="text-3xl font-bold text-primary tracking-wide uppercase not-italic">
                    AI PRACTICE
                  </h1>
                  <p className="text-sm text-muted-foreground mt-1 not-italic font-normal">
                    Pick a scenario and jump into a call
                  </p>
                </div>
              </div>

              <PlaygroundView />
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    </Suspense>
  );
}
