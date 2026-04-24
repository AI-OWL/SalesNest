/**
 * Return URL after CRM OAuth. Only same-origin path-style URLs are allowed.
 */
export const CRM_OAUTH_RETURN_TO_KEY_PREFIX = 'crm_oauth_return_to_';

export function isSafeInternalReturnPath(s: string | null | undefined): s is string {
  if (s == null || s === '') return false;
  if (!s.startsWith('/')) return false;
  if (s.startsWith('//')) return false;
  if (s.includes('://')) return false;
  return true;
}

/** If OAuth state was started with a returnTo, the sessionStorage key is prefix + state. */
export function getReturnToForOAuthState(state: string | null | undefined): string | null {
  if (typeof window === 'undefined' || !state) return null;
  try {
    const raw = sessionStorage.getItem(`${CRM_OAUTH_RETURN_TO_KEY_PREFIX}${state}`);
    if (isSafeInternalReturnPath(raw)) {
      return raw;
    }
  } catch {
    /* */
  }
  return null;
}

export function clearReturnToForOAuthState(state: string | null | undefined) {
  if (typeof window === 'undefined' || !state) return;
  try {
    sessionStorage.removeItem(`${CRM_OAUTH_RETURN_TO_KEY_PREFIX}${state}`);
  } catch {
    /* */
  }
}
