/**
 * Marketing surfaces that are light-mode only (landing, LP pages, auth).
 * Product shell keeps the user's theme preference.
 */
export function isMarketingLightPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  if (pathname === '/') return true
  return (
    pathname.startsWith('/lp') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/pricing') ||
    pathname.startsWith('/help')
  )
}

/** Inline snippet for beforeInteractive theme init (no imports). */
export const MARKETING_LIGHT_PATH_CHECK_JS =
  "var p=location.pathname||'/';var m=p==='/'||p.indexOf('/lp')===0||p.indexOf('/auth')===0||p.indexOf('/pricing')===0||p.indexOf('/help')===0;"
