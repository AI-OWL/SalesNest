'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { resolvePendingInviteLoginBlock } from '@/lib/auth/pendingInviteLoginGate';
import { inviteLandingHref } from '@/lib/auth/inviteAuth';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import { prefetchWorkspaceNav } from '@/lib/nav/prefetchMainNav';

const SPLASH_MIN_MS = 150;

/**
 * OAuth / SSO return: show the same Instagram-style splash as email login, then route.
 * Splash is rendered by AuthLoginSplashHost (session flag + mark on mount).
 */
export default function AuthPostLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const showLoginSplash = useLoginSplashStore((s) => s.show);
  const splashActive = useLoginSplashStore((s) => s.active);
  const { initialize } = useAuthStore();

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
      } catch {
        /* still route — ProtectedRoute will recover */
      }

      // Overlap splash with workspace payload so /workspace paints from cache.
      try {
        const role = useAuthStore.getState().role;
        if (role === 'admin' || role === 'owner') {
          void prefetchWorkspaceNav(queryClient);
        }
      } catch {
        /* overview hook will fetch if prefetch fails */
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
  }, [initialize, queryClient, router]);

  return null;
}
