'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { resolvePendingInviteLoginBlock } from '@/lib/auth/pendingInviteLoginGate';
import { inviteLandingHref } from '@/lib/auth/inviteAuth';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

const SPLASH_MIN_MS = 700;

/**
 * OAuth / SSO return: show the same Instagram-style splash as email login, then route.
 * Splash is rendered by AuthLoginSplashHost (session flag + mark on mount).
 */
export default function AuthPostLoginPage() {
  const router = useRouter();
  const showLoginSplash = useLoginSplashStore((s) => s.show);
  const splashActive = useLoginSplashStore((s) => s.active);
  const { initialize, fetchProfile } = useAuthStore();

  useAppTopLoader(splashActive);

  useEffect(() => {
    showLoginSplash();
  }, [showLoginSplash]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const splashStart = Date.now();
      try {
        await initialize();
        await fetchProfile();
      } catch {
        /* still route — ProtectedRoute will recover */
      }

      const elapsed = Date.now() - splashStart;
      const wait = Math.max(0, SPLASH_MIN_MS - elapsed);
      if (wait > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, wait));
      }

      if (cancelled) return;

      const st = useAuthStore.getState();
      const block = await resolvePendingInviteLoginBlock(null, st.profile?.organization_id ?? null, {
        profile: st.profile,
        user: st.user,
      });
      if (block) {
        router.replace(inviteLandingHref(block.inviteToken));
        return;
      }

      const roleHome = defaultAppHomeForRole(st.role);
      const next = resolvePostAuthOnboardingHref({
        redirectFromQuery: null,
        profile: st.profile,
        user: st.user,
        defaultHomeForRole: roleHome,
        role: st.role,
      });

      router.replace(next);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [initialize, fetchProfile, router]);

  return null;
}
