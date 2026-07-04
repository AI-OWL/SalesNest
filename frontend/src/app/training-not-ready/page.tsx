'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Legacy route — reps are no longer blocked here; send them to the app home. */
function TrainingNotReadyRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/home');
  }, [router]);

  return <RouteMorphLoading label="Opening your workspace" />;
}

export default function TrainingNotReadyPage() {
  return (
    <ProtectedRoute>
      <TrainingNotReadyRedirect />
    </ProtectedRoute>
  );
}
