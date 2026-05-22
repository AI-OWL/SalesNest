'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/**
 * After OAuth exchange, land here (no profile on the server) and route once
 * the client has loaded `profile` — avoids flashing `/home` before onboarding.
 */
export default function AuthPostLoginPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const { initialize, initialized, fetchProfile } = useAuthStore.getState();
      if (!initialized) await initialize();
      if (cancelled) return;

      let st = useAuthStore.getState();
      if (!st.user || st.user.is_anonymous) {
        router.replace('/auth/login');
        return;
      }

      if (!st.profile) {
        await fetchProfile();
        if (cancelled) return;
        st = useAuthStore.getState();
      }

      if (!st.profile?.onboarding_completed && st.role !== 'salesrep') {
        const next = resolvePostAuthOnboardingHref({
          redirectFromQuery: null,
          profile: st.profile,
          user: st.user,
          defaultHomeForRole: defaultAppHomeForRole(st.role),
          role: st.role,
        });
        router.replace(next);
        return;
      }

      router.replace(defaultAppHomeForRole(st.role));
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return <RouteMorphLoading label="Signing you in" />;
}
