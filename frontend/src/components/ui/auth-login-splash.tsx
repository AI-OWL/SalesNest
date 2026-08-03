'use client';

import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

export { LOGIN_SPLASH_STORAGE_KEY } from '@/store/loginSplashStore';

/** @deprecated Use `useLoginSplashStore.getState().show()` */
export function markLoginSplashPending() {
  useLoginSplashStore.getState().show();
}

/** @deprecated Use `useLoginSplashStore.getState().hide()` */
export function clearLoginSplashPending() {
  useLoginSplashStore.getState().hide();
}

function LoginSplashOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Signing in"
      data-testid="auth-login-splash"
      className="sn-login-splash-overlay"
    >
      <SalesNestLogo variant="full" priority className="text-4xl sm:text-5xl" />

      <div className="sn-login-splash-track" aria-hidden>
        <div className="sn-login-splash-progress" />
      </div>
    </div>
  );
}

/** Global login splash — only visible while `useLoginSplashStore.active` is true. */
export function AuthLoginSplashHost() {
  const active = useLoginSplashStore((s) => s.active);

  // Keep the blue top bar running for the full splash (login → workspace handoff).
  useAppTopLoader(active);

  useLayoutEffect(() => {
    if (!active) {
      document.body.style.removeProperty('overflow');
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.removeProperty('overflow');
    };
  }, [active]);

  if (!active || typeof document === 'undefined') {
    return null;
  }

  return createPortal(<LoginSplashOverlay />, document.body);
}
