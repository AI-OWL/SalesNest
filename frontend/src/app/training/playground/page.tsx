'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PlaygroundView } from '@/features/playground/components';

function PlaygroundPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const focus = searchParams.get('focus');

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <button
          type="button"
          onClick={() => router.push('/training')}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Practice
        </button>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Preset scenarios &amp; personas</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Pick a Company DNA scenario or describe your own. Same flow as the classic AI Practice playground.
        </p>
      </div>
      <PlaygroundView focusKey={focus} />
    </div>
  );
}

export default function TrainingPlaygroundPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense
          fallback={
            <div className="flex items-center justify-center min-h-[40vh]">
              <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary border-t-transparent" />
            </div>
          }
        >
          <PlaygroundPageContent />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}
