'use client';

import { Suspense } from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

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
      router.replace(`/settings/integrations?provider=salesforce&callback=true&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
    } else {
      router.replace('/settings/integrations?error=missing_code');
    }
  }, [router, searchParams]);

  return (
    <div className="text-center">
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-emerald-500 mx-auto mb-4"></div>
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
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-emerald-500 mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }>
        <SalesforceCallbackHandler />
      </Suspense>
    </div>
  );
}
