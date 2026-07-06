/** Rep home after invite onboarding completes. */
export const REP_APP_HOME = '/home';

export const INVITE_ACCEPT_STARTED_KEY = 'salesnest_invite_accept_started';

export function isInviteAcceptPath(path: string | null | undefined): boolean {
  const pathname = (path ?? '').split('?')[0]?.split('#')[0] ?? '';
  return pathname.startsWith('/invite/');
}

export function inviteTokenFromAcceptPath(path: string | null | undefined): string | null {
  const raw = (path ?? '').trim();
  if (!raw) return null;
  const pathname = raw.split('?')[0]?.split('#')[0] ?? '';
  if (!pathname.startsWith('/invite/')) return null;
  const token = pathname.slice('/invite/'.length);
  return token ? decodeURIComponent(token.trim()) : null;
}

/** Set when the user clicks Accept invitation on the invite landing page. */
export function markInviteAcceptStarted(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(INVITE_ACCEPT_STARTED_KEY, token.trim());
  } catch {
    /* ignore */
  }
}

export function clearInviteAcceptStarted(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(INVITE_ACCEPT_STARTED_KEY);
  } catch {
    /* ignore */
  }
}

export function readInviteAcceptStartedToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(INVITE_ACCEPT_STARTED_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

/** Login is allowed only after Accept invitation was clicked for this invite token. */
export function canProceedWithPendingInviteLogin(redirectFromQuery: string | null | undefined): boolean {
  const started = readInviteAcceptStartedToken();
  if (!started) return false;
  const redirectToken = inviteTokenFromAcceptPath(redirectFromQuery);
  return Boolean(redirectToken && redirectToken === started);
}

/** Login URL after sign-out so invite acceptance can use the correct Google account. */
export function buildInviteSwitchLoginUrl(
  inviteToken: string,
  options?: { loginHint?: string | null; message?: string },
): string {
  markInviteAcceptStarted(inviteToken);
  const params = new URLSearchParams();
  params.set('redirect', `/invite/${encodeURIComponent(inviteToken)}?accept=1`);
  params.set('switch_account', '1');
  params.set('accept_invite', '1');
  if (options?.loginHint?.trim()) {
    params.set('login_hint', options.loginHint.trim());
  }
  if (options?.message?.trim()) {
    params.set('message', options.message.trim());
  }
  return `/auth/login?${params.toString()}`;
}

/** Login URL when the user clicks Accept invitation on the invite landing page. */
export function buildInviteAcceptLoginUrl(
  inviteToken: string,
  options?: { loginHint?: string | null },
): string {
  markInviteAcceptStarted(inviteToken);
  const params = new URLSearchParams();
  params.set('redirect', `/invite/${encodeURIComponent(inviteToken)}?accept=1`);
  params.set('accept_invite', '1');
  if (options?.loginHint?.trim()) {
    params.set('login_hint', options.loginHint.trim());
  }
  return `/auth/login?${params.toString()}`;
}

export function inviteLandingHref(token: string): string {
  return `/invite/${encodeURIComponent(token)}`;
}

type SearchParamsLike = { get: (key: string) => string | null };

export function isInviteSwitchLogin(searchParams: SearchParamsLike): boolean {
  return searchParams.get('switch_account') === '1';
}

export function isInviteAcceptLogin(searchParams: SearchParamsLike): boolean {
  return searchParams.get('accept_invite') === '1';
}

export function loginHintFromSearchParams(searchParams: SearchParamsLike): string | null {
  return searchParams.get('login_hint')?.trim() || null;
}

export function inviteAcceptPendingFromSearchParams(searchParams: SearchParamsLike): boolean {
  return searchParams.get('accept') === '1';
}

export function invitePathWithAccept(token: string): string {
  return `/invite/${encodeURIComponent(token)}?accept=1`;
}
