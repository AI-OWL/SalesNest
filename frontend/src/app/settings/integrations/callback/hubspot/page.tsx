'use client';

import { Suspense } from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getReturnToForOAuthState, isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';

/**
 * HubSpot OAuth Callback Handler
 *
 * Routing logic:
 * 1. If returnTo is an onboarding path → redirect back to onboarding with
 *    callback params so TeamOnboardingFlow can complete the OAuth exchange
 *    and then call complete-team seamlessly.
 * 2. If returnTo is a CRM enrichment path → redirect there with connected=true.
 * 3. Otherwise → existing /settings/integrations flow.
 */
function HubSpotCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      router.replace(
        `/settings/integrations?provider=hubspot&error=${encodeURIComponent(error)}`,
      );
      return;
    }

    if (!code || !state) {
      router.replace('/settings/integrations?error=missing_code');
      return;
    }

    const encodedCode = encodeURIComponent(code);
    const encodedState = encodeURIComponent(state);

    // Read returnTo that was stashed when OAuth was initiated
    const returnTo = getReturnToForOAuthState(state);
    const safeReturn = isSafeInternalReturnPath(returnTo) ? returnTo! : null;

    if (safeReturn) {
      const sep = safeReturn.includes('?') ? '&' : '?';

      // Onboarding path — send callback params back so the onboarding page
      // can complete the OAuth exchange AND call complete-team without leaving
      // the onboarding flow.
      if (safeReturn.startsWith('/onboarding')) {
        router.replace(
          `${safeReturn}${sep}callback=true&provider=hubspot&code=${encodedCode}&state=${encodedState}`,
        );
        return;
      }

      // CRM enrichment path — pass connected=true so the page shows State 2
      if (
        safeReturn === '/hatch/admin/crm-enrichment' ||
        safeReturn === '/hatch/setup/crm-enrichment' ||
        (safeReturn.startsWith('/hatch/') && safeReturn.includes('crm-enrichment'))
      ) {
        router.replace(
          `${safeReturn}${sep}connected=true&provider=hubspot&callback=true&code=${encodedCode}&state=${encodedState}`,
        );
        return;
      }

      // Any other safe internal path — pass callback params through
      router.replace(
        `${safeReturn}${sep}provider=hubspot&callback=true&code=${encodedCode}&state=${encodedState}`,
      );
      return;
    }

    // Default: existing settings/integrations flow
    router.replace(
      `/settings/integrations?provider=hubspot&callback=true&code=${encodedCode}&state=${encodedState}`,
    );
  }, [router, searchParams]);

  return (
    <div className="text-center">
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-[color:var(--blue)] mx-auto mb-4" />
      <p className="text-muted-foreground">Connecting to HubSpot...</p>
    </div>
  );
}

export default function HubSpotCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Suspense
        fallback={
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-[color:var(--blue)] mx-auto mb-4" />
            <p className="text-muted-foreground">Loading...</p>
          </div>
        }
      >
        <HubSpotCallbackHandler />
      </Suspense>
    </div>
  );
}