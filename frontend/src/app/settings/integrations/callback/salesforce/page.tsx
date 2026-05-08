'use client';

import { Suspense } from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getReturnToForOAuthState, isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';

/**
 * Salesforce OAuth Callback Handler
 */
function SalesforceCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      router.replace(`/settings/integrations?provider=salesforce&error=${encodeURIComponent(error)}`);
      return;
    }

    if (code && state) {
      const integrationTarget = `/settings/integrations?provider=salesforce&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
      const returnTo = getReturnToForOAuthState(state);
      if (isSafeInternalReturnPath(returnTo)) {
        const toCrmEnrichment =
          returnTo === '/hatch/admin/crm-enrichment' ||
          (returnTo.startsWith('/hatch/') && returnTo.includes('crm-enrichment'));
        const oauthParams = toCrmEnrichment
          ? `connected=true&provider=salesforce&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
          : `provider=salesforce&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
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
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-[color:var(--blue)] mx-auto mb-4"></div>
      <p className="text-muted-foreground">Connecting to Salesforce...</p>
    </div>
  );
}

/**
 * Salesforce OAuth Callback Page
 */
export default function SalesforceCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Suspense fallback={
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-[color:var(--blue)] mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }>
        <SalesforceCallbackHandler />
      </Suspense>
    </div>
  );
}
