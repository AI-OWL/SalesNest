/** True when the user must set a new password before using the app (invite provisioning). */
export function profileMustChangePassword(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return false;
  const p = profile as {
    must_change_password?: boolean;
    onboarding_data?: { must_change_password?: boolean } | null;
  };
  if (p.must_change_password === true) return true;
  const od = p.onboarding_data;
  if (od && typeof od === 'object' && !Array.isArray(od)) {
    return od.must_change_password === true;
  }
  return false;
}

export function requiredPasswordChangeHref(redirectTo?: string | null): string {
  const base = '/auth/required-password-change';
  const r = typeof redirectTo === 'string' ? redirectTo.trim() : '';
  if (r.startsWith('/') && !r.startsWith('//')) {
    return `${base}?redirect=${encodeURIComponent(r)}`;
  }
  return base;
}
