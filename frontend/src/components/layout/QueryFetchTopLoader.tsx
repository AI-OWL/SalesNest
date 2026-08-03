'use client';

/**
 * @deprecated Do not mount alongside `<NextTopLoader />`.
 * Route navigations already drive the global top bar. Wiring React Query
 * fetches into the same bar caused a second progress sweep after each page load.
 * Kept for reference only — prefer silent in-shell data loading.
 */
export function QueryFetchTopLoader() {
  return null;
}
