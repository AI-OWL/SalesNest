import { INVITE_ACCEPT_STARTED_KEY } from '@/lib/auth/inviteAuth';

/**
 * Remove Supabase and SalesNest client auth artifacts so the next navigation
 * cannot silently restore the previous workspace session (common on invite flows).
 */
export function clearClientAuthStorage(): void {
  if (typeof window === 'undefined') return;

  let preservedInviteAccept: string | null = null;
  try {
    preservedInviteAccept = sessionStorage.getItem(INVITE_ACCEPT_STARTED_KEY);
    sessionStorage.clear();
    if (preservedInviteAccept) {
      sessionStorage.setItem(INVITE_ACCEPT_STARTED_KEY, preservedInviteAccept);
    }
  } catch {
    /* ignore */
  }

  try {
    const keys = Object.keys(localStorage);
    for (const key of keys) {
      if (
        key.startsWith('sb-') ||
        key.includes('supabase') ||
        key.startsWith('sn_') ||
        key.startsWith('supabase.')
      ) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    /* ignore */
  }

  try {
    document.cookie.split(';').forEach((part) => {
      const name = part.split('=')[0]?.trim();
      if (!name) return;
      if (
        name.startsWith('sb-') ||
        name.includes('supabase') ||
        name.startsWith('sn_')
      ) {
        document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      }
    });
  } catch {
    /* ignore */
  }
}
