'use client';

import { Suspense } from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * HubSpot OAuth Callback Handler
 */
function HubSpotCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      router.replace(`/settings/integrations?provider=hubspot&error=${encodeURIComponent(error)}`);
      return;
    }

    if (code && state) {
      router.replace(`/settings/integrations?provider=hubspot&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
    } else {
      router.replace('/settings/integrations?error=missing_code');
    }
  }, [router, searchParams]);

  return (
    <div className="text-center">
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-emerald-500 mx-auto mb-4"></div>
      <p className="text-muted-foreground">Connecting to HubSpot...</p>
    </div>
  );
}

/**
 * HubSpot OAuth Callback Page
 */
export default function HubSpotCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Suspense fallback={
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-emerald-500 mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }>
        <HubSpotCallbackHandler />
      </Suspense>
    </div>
  );
}
