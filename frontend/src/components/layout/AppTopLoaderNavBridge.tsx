'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  beginPendingNav,
  ensureNProgressHoldPatch,
  getAppTopLoaderActiveCallers,
  settlePendingNav,
} from '@/lib/topLoader/appTopLoaderHold';

/**
 * After the route commits, give shell `loading.tsx` / page data holds time to
 * acquire before clearing the nav hold. Too short → bar dies then restarts.
 */
const HANDOFF_MS = 1_200;

function toAbsoluteURL(url: string) {
  return new URL(url, window.location.href).href;
}

function isSameHostName(current: string, target: string) {
  const a = new URL(toAbsoluteURL(current));
  const b = new URL(toAbsoluteURL(target));
  return a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '');
}

function isHashOnlyNav(current: string, target: string) {
  const a = new URL(toAbsoluteURL(current));
  const b = new URL(toAbsoluteURL(target));
  return (
    a.hostname === b.hostname &&
    a.pathname === b.pathname &&
    a.search === b.search &&
    a.hash !== b.hash
  );
}

function pathOrSearchChanged(current: string, target: string) {
  const a = new URL(toAbsoluteURL(current));
  const b = new URL(toAbsoluteURL(target));
  return a.pathname !== b.pathname || a.search !== b.search;
}

function findClosestAnchor(el: EventTarget | null): HTMLAnchorElement | null {
  let node = el as HTMLElement | null;
  while (node && node.tagName?.toLowerCase() !== 'a') {
    node = node.parentElement;
  }
  return node as HTMLAnchorElement | null;
}

/**
 * Seamless page switches: top bar starts on navigation and stays until the
 * destination shell loader / page wait finishes (one continuous bar).
 */
export function AppTopLoaderNavBridge() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    ensureNProgressHoldPatch();

    const onClick = (event: MouseEvent) => {
      try {
        if (event.defaultPrevented) return;
        if (event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const anchor = findClosestAnchor(event.target);
        const href = anchor?.href;
        if (!href || !anchor) return;
        if (anchor.target && anchor.target !== '' && anchor.target !== '_self') return;

        const externalScheme = ['tel:', 'mailto:', 'sms:', 'blob:', 'download:'].some((s) =>
          href.startsWith(s),
        );
        if (externalScheme) return;
        if (!toAbsoluteURL(href).startsWith('http')) return;
        if (!isSameHostName(window.location.href, href)) return;

        const current = window.location.href;
        if (href === current) return;
        if (isHashOnlyNav(current, href)) return;

        beginPendingNav();
      } catch {
        /* ignore */
      }
    };

    document.addEventListener('click', onClick, true);

    // Programmatic router.push: only start for real path/search changes (not
    // every soft pushState), which previously restarted the bar constantly.
    let pushOrig: History['pushState'] | null = null;
    const wrapTimer = window.setTimeout(() => {
      pushOrig = history.pushState.bind(history);
      history.pushState = (...args: Parameters<History['pushState']>) => {
        try {
          const url = args[2];
          if (url != null) {
            const next = toAbsoluteURL(String(url));
            const current = window.location.href;
            if (pathOrSearchChanged(current, next) && !isHashOnlyNav(current, next)) {
              beginPendingNav();
            }
          }
        } catch {
          /* ignore */
        }
        return pushOrig!(...args);
      };
    }, 0);

    return () => {
      document.removeEventListener('click', onClick, true);
      window.clearTimeout(wrapTimer);
      if (pushOrig) history.pushState = pushOrig;
    };
  }, []);

  useEffect(() => {
    const started = Date.now();
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      // ShellRouteLoading or page loader took ownership — drop nav hold, keep bar.
      if (getAppTopLoaderActiveCallers() > 0) {
        settlePendingNav();
        return;
      }
      if (Date.now() - started >= HANDOFF_MS) {
        settlePendingNav();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [pathname, searchParams]);

  return null;
}
