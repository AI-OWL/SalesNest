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

type UserMetadataCarrier = { user_metadata?: Record<string, unknown> | null } | null | undefined;

/** Profile flag or Supabase invite metadata (temp-password provisioning). */
export function userMustChangePassword(profile: unknown, user?: UserMetadataCarrier): boolean {
  if (profile && typeof profile === 'object') {
    const explicit = (profile as { must_change_password?: boolean }).must_change_password;
    if (explicit === false) return false;
  }
  if (profileMustChangePassword(profile)) return true;
  const meta = user?.user_metadata;
  return meta != null && typeof meta === 'object' && meta.must_change_password === true;
}

/** Align profile with invite auth metadata when the API row is missing the flag. */
export function mergeInviteMustChangePasswordIntoProfile(
  profile: Record<string, unknown> | null,
  user?: UserMetadataCarrier,
): Record<string, unknown> | null {
  if (!profile) return profile;
  if (profile.must_change_password === false) return profile;
  if (profileMustChangePassword(profile)) return profile;
  const meta = user?.user_metadata;
  if (meta == null || typeof meta !== 'object' || meta.must_change_password !== true) {
    return profile;
  }
  const od =
    profile.onboarding_data != null &&
    typeof profile.onboarding_data === 'object' &&
    !Array.isArray(profile.onboarding_data)
      ? { ...(profile.onboarding_data as Record<string, unknown>) }
      : {};
  od.must_change_password = true;
  return { ...profile, must_change_password: true, onboarding_data: od };
}

export function requiredPasswordChangeHref(redirectTo?: string | null): string {
  const base = '/auth/required-password-change';
  const r = typeof redirectTo === 'string' ? redirectTo.trim() : '';
  if (r.startsWith('/') && !r.startsWith('//')) {
    return `${base}?redirect=${encodeURIComponent(r)}`;
  }
  return base;
}
