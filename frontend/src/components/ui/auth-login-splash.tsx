'use client';

import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';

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
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100vw',
        height: '100dvh',
        minHeight: '100dvh',
        margin: 0,
        padding: 0,
        backgroundColor: '#141416',
        color: '#f2f2f7',
        boxSizing: 'border-box',
      }}
    >
      <SalesNestLogo variant="full" priority className="text-4xl sm:text-5xl" />

      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 2,
          overflow: 'hidden',
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
        }}
      >
        <div className="sn-login-splash-progress" />
      </div>
    </div>
  );
}

/** Global login splash — only visible while `useLoginSplashStore.active` is true. */
export function AuthLoginSplashHost() {
  const active = useLoginSplashStore((s) => s.active);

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
