/** Login URL after sign-out so invite acceptance can use the correct Google account. */
export function buildInviteSwitchLoginUrl(
  inviteToken: string,
  options?: { loginHint?: string | null; message?: string },
): string {
  const params = new URLSearchParams();
  params.set('redirect', `/invite/${encodeURIComponent(inviteToken)}`);
  params.set('switch_account', '1');
  if (options?.loginHint?.trim()) {
    params.set('login_hint', options.loginHint.trim());
  }
  if (options?.message?.trim()) {
    params.set('message', options.message.trim());
  }
  return `/auth/login?${params.toString()}`;
}

type SearchParamsLike = { get: (key: string) => string | null };

export function isInviteSwitchLogin(searchParams: SearchParamsLike): boolean {
  return searchParams.get('switch_account') === '1';
}

export function loginHintFromSearchParams(searchParams: SearchParamsLike): string | null {
  return searchParams.get('login_hint')?.trim() || null;
}
