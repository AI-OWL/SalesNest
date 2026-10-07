'use client';

/**
 * Legacy / deep-link route for practice calls.
 * Renders the same overlay modal instead of a separate full page.
 */

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { PracticeVoiceCallOverlay } from '@/features/training/components/PracticeVoiceCallOverlay';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** In-app paths only, so a crafted link cannot send the rep off-site when they cancel a call. */
function safeReturnTo(raw: string | null): string | null {
  const value = (raw ?? '').trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('://') || value.includes('\\')) return null;
  return value;
}

export default function TrainingSessionPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const sessionId = params.sessionId as string;
  const mode = searchParams.get('mode');
  const returnToParam = searchParams.get('return_to');
  const moduleIdParam = searchParams.get('module_id');

  const { getToken } = useAuthStore();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getToken().then((authToken) => {
      if (!cancelled) setToken(authToken);
    });
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  if (!token) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <RouteMorphLoading label="Preparing practice call…" variant="embedded" />
      </div>
    );
  }

  return (
    <PracticeVoiceCallOverlay
      open
      sessionId={sessionId}
      token={token}
      mode={mode}
      returnTo={returnToParam}
      moduleId={moduleIdParam}
      onClose={() => router.push(safeReturnTo(returnToParam) ?? '/training')}
    />
  );
}
