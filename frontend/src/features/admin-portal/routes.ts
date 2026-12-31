/** Where each pre-portal admin page now lives. Deeper legacy routes (detail pages, editors, OAuth callbacks) stay put. */
const MOVED: Record<string, string> = {
  '/workspace': '/admin/overview',
  '/dashboard': '/admin/overview',
  '/analytics': '/admin/analytics',
  '/companydna': '/admin/knowledge',
  '/library': '/admin/roleplay/courses',
  '/training': '/admin/roleplay/practice',
  '/training/history': '/admin/roleplay/history',
  '/training/analyze': '/admin/calls/upload',
  '/home/call-insights': '/admin/calls',
  '/home/deal-risk': '/admin/calls/deal-risk',
  '/team': '/admin/teams',
  '/team/invite': '/admin/teams/invites',
  '/settings': '/admin/settings/account',
  '/settings/integrations': '/admin/settings/integrations',
  '/profile': '/admin/settings/profile',
  '/app': '/admin/analytics/performance',
  '/app/deals': '/admin/deals',
  '/app/calls': '/admin/calls/scored',
  '/app/practice': '/admin/roleplay',
  '/app/review-queue': '/admin/deals/review',
  '/app/integrations': '/admin/settings/connections',
};

/** Earlier /admin URLs for pages that moved or duplicated an original page. */
export const RENAMED: Record<string, string> = {
  'overview/huddle': '/admin/overview',
  'analytics/insights': '/admin/analytics',
  'calls/capture': '/admin/calls',
  'teams/roster': '/admin/teams',
  'teams/members': '/admin/teams',
  'overview/status': '/admin/overview',
  'analytics/dashboard': '/admin/analytics',
  'calls/intelligence': '/admin/analytics?tab=real-calls',
  'calls/deals': '/admin/calls/deal-risk',
  'knowledge/company-dna': '/admin/knowledge',
  'knowledge/bots': '/admin/roleplay',
  'settings/members': '/admin/settings/account?tab=team',
  'settings/real-calls': '/admin/settings/routing',
  'calls/crm': '/admin/settings/crm',
  'calls/triggers': '/admin/settings/triggers',
};

const BACK: Record<string, string> = {
  // Knowledge Base replaces Company DNA, so it has no original page behind it.
  ...Object.fromEntries(Object.entries(MOVED).filter(([from]) => from !== '/companydna' && !from.startsWith('/app')).map(([from, to]) => [to, from])),
  '/admin/overview': '/workspace',
  '/admin/roleplay/cold-calls': '/training',
  '/admin/roleplay/check-in-calls': '/training',
  '/admin/roleplay/renewal-calls': '/training',
  '/admin/roleplay/gatekeeper-calls': '/training',
  '/admin/roleplay/warm-calls': '/training',
  '/admin/roleplay/discovery-calls': '/training',
  '/admin/roleplay/focus-calls': '/training',
};

const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

export const isAdminPath = (p: string) => p === '/admin' || p.startsWith('/admin/');

/** The /admin URL for an old admin URL, or null when it hasn't moved. */
export function adminPathFor(pathname: string, search = '', hash = ''): string | null {
  const deal = /^\/app\/deals\/([0-9a-f-]{36})$/.exec(trim(pathname));
  if (deal) return `/admin/deals?deal=${deal[1]}`;
  const moved = MOVED[trim(pathname)];
  if (!moved) return null;
  const query = search.replace(/^\?/, '');
  return `${moved}${query ? `?${query}` : ''}${hash}`;
}

/** The old path for a page hosted under /admin, so existing path checks keep working. */
export const legacyPath = (pathname: string) => BACK[trim(pathname)] ?? pathname;

/** True for pages built for the portal, as opposed to original pages hosted inside it. */
export const isNewAdminPage = (p: string) => isAdminPath(p) && !BACK[trim(p)];

/** Keeps in-page navigation (tabs, filters) inside /admin instead of bouncing through the old route. */
export function samePortalHref(href: string): string {
  if (typeof window === 'undefined' || !isAdminPath(window.location.pathname)) return href;
  const here = trim(window.location.pathname);
  const url = new URL(href, window.location.origin);
  // Several /admin pages can host one original page; stay on the current one.
  if (BACK[here] === trim(url.pathname)) return `${here}${url.search}${url.hash}`;
  return adminPathFor(url.pathname, url.search, url.hash) ?? href;
}
