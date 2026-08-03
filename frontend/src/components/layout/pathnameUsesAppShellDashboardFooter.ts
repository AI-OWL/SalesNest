/**
 * Paths that show the standard {@link DashboardAppFooter} from {@link AppShell} (end-of-scroll legal rail).
 *
 * Exclude surfaces that intentionally own their footer (different tone/copy) or do not use the main chrome.
 */
export function pathnameUsesAppShellDashboardFooter(pathname: string): boolean {
  if (!pathname || pathname.startsWith('/_')) return false;
  if (pathname.startsWith('/onboarding')) return false;
  if (pathname.startsWith('/auth')) return false;
  if (pathname.startsWith('/lp')) return false;

  /** DNA module create adjusts footer variant (`tone="dnaInk"`) from React state , keep page-owned footer. */
  if (pathname.startsWith('/library/create')) return false;

  return true;
}
