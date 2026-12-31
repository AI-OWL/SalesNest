/**
 * Canonical brand asset paths under `frontend/public/brand/`.
 * Replace `logo-mark.png` — no code changes needed.
 * (`full` variant composes icon + wordmark in `SalesNestLogo`.)
 */
export const BRAND_ASSETS = {
  /** Icon + wordmark is composed in code; only the mark PNG is required. */
  logoFull: '/brand/logo-mark.png',
  logoMark: '/brand/logo-mark.png',
  favicon32: '/brand/favicon-32.png',
  favicon512: '/brand/favicon-512.png',
  ogImage: '/brand/kit/png/salesnest-og-1200x630.png',
} as const;

export const BRAND_LOGO_SIZES = {
  mark: { width: 554, height: 330 },
} as const;
