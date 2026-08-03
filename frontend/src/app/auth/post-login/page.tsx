'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { resolvePendingInviteLoginBlock } from '@/lib/auth/pendingInviteLoginGate';
import { inviteLandingHref } from '@/lib/auth/inviteAuth';
import { useLoginSplashStore } from '@/store/loginSplashStore';

const SPLASH_MIN_MS = 150;

/**
 * OAuth / SSO return: show the same Instagram-style splash as email login, then route.
 * Splash + top bar are owned by AuthLoginSplashHost.
 */
export default function AuthPostLoginPage() {
  const router = useRouter();
  const showLoginSplash = useLoginSplashStore((s) => s.show);
  const { initialize } = useAuthStore();

  useEffect(() => {
    showLoginSplash();
  }, [showLoginSplash]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const splashStart = Date.now();
      try {
        await initialize();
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
        useLoginSplashStore.getState().hide();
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
  }, [initialize, router]);

  return null;
}
