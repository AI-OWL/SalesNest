'use client';

import { Suspense } from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getReturnToForOAuthState, isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';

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
      const integrationTarget = `/settings/integrations?provider=hubspot&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
      const returnTo = getReturnToForOAuthState(state);
      if (isSafeInternalReturnPath(returnTo)) {
        const toCrmEnrichment =
          returnTo === '/hatch/setup/crm-enrichment' ||
          returnTo === '/hatch/admin/crm-enrichment' ||
          (returnTo.startsWith('/hatch/') && returnTo.includes('crm-enrichment'));
        const oauthParams = toCrmEnrichment
          ? `connected=true&provider=hubspot&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
          : `provider=hubspot&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
        const sep = returnTo!.includes('?') ? '&' : '?';
        router.replace(`${returnTo}${sep}${oauthParams}`);
        return;
      }
      router.replace(integrationTarget);
    } else {
      router.replace('/settings/integrations?error=missing_code');
    }
  }, [router, searchParams]);

  return (
    <div className="text-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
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
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }>
        <HubSpotCallbackHandler />
      </Suspense>
    </div>
  );
}
