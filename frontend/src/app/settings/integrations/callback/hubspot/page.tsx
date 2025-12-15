'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * HubSpot OAuth Callback Page
 *
 * Handles the OAuth redirect from HubSpot and passes the code
 * back to the integrations page.
 */
export default function HubSpotCallbackPage() {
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
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-muted-foreground">Connecting to HubSpot...</p>
      </div>
    </div>
  );
}
