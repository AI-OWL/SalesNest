'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';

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

      if (!st.profile?.onboarding_completed) {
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

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 bg-[#0a0a0b] px-4 text-center">
      <div
        className="h-9 w-9 animate-spin rounded-full border-2 border-zinc-600 border-t-[#4F8EF7]"
        aria-hidden
      />
      <p className="text-sm text-zinc-400">Signing you in…</p>
    </div>
  );
}
