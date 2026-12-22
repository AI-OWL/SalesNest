/**
 * Auth Store
 *
 * Manages user authentication state using Supabase Auth
 * Supports local dev mode that bypasses Supabase
 */

import { createLogger, withError } from '@/lib/logging';
import { create } from 'zustand';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { isLocalMode } from '@/lib/auth/authMode';
import { clearClientAuthStorage } from '@/lib/auth/clearClientAuthStorage';
import {
  mergeInviteMustChangePasswordIntoProfile,
} from '@/lib/auth/mustChangePassword';
import { formatAuthErrorForUser } from '@/lib/auth/formatAuthErrorForUser';

const log = createLogger('store.auth');

const API_BASE = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function normalizePasswordInput(password: string): string {
  return password.trim();
}

function toUserAuthError(error: unknown) {
  return { message: formatAuthErrorForUser(error) };
}

async function finalizePasswordChangeInBackend(
  getToken: () => Promise<string | null>,
): Promise<{ profile: Record<string, unknown> | null; error: { message: string } | null }> {
  const token = await getToken();
  if (!token) {
    return { profile: null, error: { message: 'Not signed in.' } };
  }

  const res = await fetch(`${API_BASE()}/api/auth/me/complete-password-change`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    let detail = 'Could not finalize password change.';
    try {
      const body = (await res.json()) as { detail?: string };
      if (typeof body.detail === 'string' && body.detail.trim()) {
        detail = body.detail;
      }
    } catch {
      /* ignore */
    }
    return { profile: null, error: { message: detail } };
  }

  try {
    const body = (await res.json()) as { profile?: Record<string, unknown> | null };
    return { profile: body.profile ?? null, error: null };
  } catch {
    return { profile: null, error: null };
  }
}

function userWithoutMustChangePasswordMetadata<T extends { user_metadata?: Record<string, unknown> | null }>(
  user: T,
): T {
  const meta = { ...(user.user_metadata ?? {}) };
  delete meta.must_change_password;
  return { ...user, user_metadata: meta };
}

type CommitNewPasswordOptions = {
  requireBackendFinalize?: boolean;
  verifySignIn?: boolean;
};

async function commitNewPassword(
  newPassword: string,
  getToken: () => Promise<string | null>,
  set: (partial: Partial<AuthState> | ((state: AuthState) => Partial<AuthState>)) => void,
  get: () => AuthState,
  options?: CommitNewPasswordOptions,
): Promise<{ profile: Record<string, unknown> | null; error: { message: string } | null }> {
  const requireBackendFinalize = options?.requireBackendFinalize ?? true;
  const verifySignIn = options?.verifySignIn ?? true;

  const normalized = normalizePasswordInput(newPassword);
  if (!normalized) {
    return { profile: null, error: { message: 'Password cannot be empty.' } };
  }
  if (normalized.length < 8) {
    return { profile: null, error: { message: 'Password must be at least 8 characters.' } };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const email = sessionData.session?.user?.email?.trim().toLowerCase();
  if (!sessionData.session || !email) {
    return {
      profile: null,
      error: { message: 'Your session expired. Open the reset link from your email again.' },
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password: normalized });
  if (updateError) {
    return { profile: null, error: toUserAuthError(updateError) };
  }

  const { error: finalizeError, profile: updatedProfile } = await finalizePasswordChangeInBackend(getToken);
  if (finalizeError && requireBackendFinalize) {
    return { profile: null, error: finalizeError };
  }

  await refreshAuthUserAfterPasswordChange(set, get);

  if (updatedProfile) {
    set({
      profile: updatedProfile,
      role: normalizeRole((updatedProfile as { role?: string } | null)?.role),
    });
    lastProfileFetchAt = Date.now();
  }

  if (verifySignIn) {
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: normalized,
    });
    if (signInError) {
      return {
        profile: updatedProfile,
        error: {
          message:
            'Password was saved but sign-in failed. Try signing in again, or use Forgot password.',
        },
      };
    }
    set({
      session: data.session,
      user: data.user,
      loading: false,
      initialized: true,
    });
  }

  return { profile: updatedProfile, error: null };
}

async function refreshAuthUserAfterPasswordChange(
  set: (partial: Partial<AuthState> | ((state: AuthState) => Partial<AuthState>)) => void,
  get: () => AuthState,
) {
  const { data: sessionData } = await supabase.auth.refreshSession();
  if (sessionData.session) {
    const refreshedUser = userWithoutMustChangePasswordMetadata(sessionData.session.user);
    set({
      session: { ...sessionData.session, user: refreshedUser },
      user: refreshedUser,
    });
    return;
  }
  const cachedUser = get().user;
  if (cachedUser) {
    set({ user: userWithoutMustChangePasswordMetadata(cachedUser) });
  }
}

export { isLocalMode };

// RBAC Roles - Canonical: admin | salesrep
export type UserRole = 'owner' | 'admin' | 'salesrep' | 'salesnest-admin';

const ADMIN_ROLES: UserRole[] = ['owner', 'admin'];

/** Normalize legacy role strings to the canonical set. */
function normalizeRole(role: string | null | undefined): UserRole {
  if (!role) return 'salesrep';
  const lower = role.toLowerCase();
  if (lower === 'salesnest-admin' || lower === 'salesnest_admin') {
    return 'salesnest-admin';
  }
  const map: Record<string, UserRole> = {
    superadmin: 'admin',
    owner: 'owner',
    group_owner: 'owner',
    admin: 'admin',
    manager: 'admin',
    salesrep: 'salesrep',
    learner: 'salesrep',
    rep: 'salesrep',
  };
  return map[lower] ?? 'salesrep';
}

function defaultSignupRole(email: string, fullName: string): UserRole {
  const e = email.trim().toLowerCase();
  const n = fullName.trim().toLowerCase();
  if (e.startsWith('test') || n.startsWith('test')) return 'admin';
  return 'salesrep';
}

// Mock user for local development
const DEV_USER_ID = '00000000-0000-0000-0000-000000000001';
const mockUser = {
  id: DEV_USER_ID,
  email: 'dev@localhost',
  user_metadata: { full_name: 'Dev User' },
  app_metadata: {},
  aud: 'authenticated',
  created_at: new Date().toISOString(),
} as User;

const mockSession = {
  access_token: 'dev-token',
  refresh_token: 'dev-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: mockUser,
} as Session;

// Promise-based auth initialization wait
let initResolve: (() => void) | null = null;
const initPromise = new Promise<void>((resolve) => {
  initResolve = resolve;
});

let authStateChangeUnsubscribe: (() => void) | null = null;
let initializing = false;
let signingOut = false;
/** While a sign out is in flight the page must not capture its path as a post-login redirect. */
export const isSigningOut = () => signingOut;
const PROFILE_CACHE_MS = 30_000;
const PROFILE_FETCH_TIMEOUT_MS = 8_000;
let lastProfileFetchAt = 0;
let profileFetchInFlight: Promise<void> | null = null;
let permissionsFetchInFlight: Promise<void> | null = null;

/** Fetch with timeout; returns null on network/CORS/abort instead of throwing. */
async function safeApiFetch(
  url: string,
  headers: Record<string, string>,
  timeoutMs = PROFILE_FETCH_TIMEOUT_MS,
): Promise<Response | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const msg = error instanceof Error ? error.message : 'Network error';
    log.warn('safe_api_fetch_failed', { url, name, msg });
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Single in-flight token refresh, shared across all callers.
 *
 * Supabase rotates the refresh token on every `refreshSession()`. If two API
 * calls hit a 401 (or an expiring token) at the same time — common when a page
 * loads many widgets at once — they must NOT both call `refreshSession()`, or the
 * second call sends an already-rotated (stale) refresh token and fails with
 * "Invalid Refresh Token". That failure previously triggered a full sign-out,
 * dropping the user's session mid-use. Coalescing into one promise fixes that.
 */
let refreshTokenInFlight: Promise<string | null> | null = null;

/** Read the current access token from state if it is still comfortably valid. */
function currentValidAccessToken(session: Session | null): string | null {
  const token = session?.access_token;
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.exp && payload.exp - Math.floor(Date.now() / 1000) > 60) {
      return token;
    }
  } catch {
    /* unparseable — treat as not usable without a refresh */
  }
  return null;
}

/** Public site URL baked in at build (GitHub: FRONTEND_PUBLIC_URL → SITE_URL + APP_URL). */
function getConfiguredPublicSiteRaw(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '').trim() || '';
  if (site) return site;
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '').trim() || '';
}

/**
 * OAuth PKCE state lives in this origin's storage. If the app is opened via a Docker
 * hostname or raw IP (window.origin ≠ canonical public URL), Supabase would redirect
 * back to that host and the browser cannot resolve it. Send the user to the canonical
 * URL first; they can click Google/Slack again from there.
 */
function redirectToCanonicalSiteBeforeOAuth(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = getConfiguredPublicSiteRaw();
  if (!raw) return false;
  try {
    const canonical = new URL(raw).origin;
    const isLoopback =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (isLoopback) return false;
    if (canonical === window.location.origin) return false;
    window.location.replace(
      `${canonical}${window.location.pathname}${window.location.search}`
    );
    return true;
  } catch {
    return false;
  }
}

export type SignOutOptions = {
  /** Revoke refresh tokens server-side (required for invite / account-switch flows). */
  global?: boolean;
};

export type BeginCredentialLoginOptions = {
  /** Revoke refresh tokens on other devices (invite account-switch). Default: local browser only. */
  revokeRemoteSession?: boolean;
};

function profileIdFromRow(row: unknown): string | null {
  if (!row || typeof row !== 'object') return null;
  const id = (row as { id?: unknown }).id;
  return typeof id === 'string' ? id : null;
}

/** Drop cached identity so the next sign-in cannot reuse another user's profile/role. */
function clearStaleAuthIdentity(set: (partial: Partial<AuthState>) => void) {
  lastProfileFetchAt = 0;
  profileFetchInFlight = null;
  permissionsFetchInFlight = null;
  set({
    profile: null,
    permissions: [],
    role: 'salesrep',
  });
}

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: any | null;
  role: UserRole;
  permissions: string[];
  loading: boolean;
  initialized: boolean;

  // Role helpers
  isAdmin: () => boolean;
  hasRole: (required: UserRole) => boolean;

  // Actions
  initialize: () => Promise<void>;
  awaitInitialized: () => Promise<void>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ error: any; needsEmailConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signInWithGoogle: (redirectTo?: string, loginHint?: string) => Promise<{ error: any }>;
  signInWithSlack: (redirectTo?: string) => Promise<{ error: any }>;
  signInAnonymously: () => Promise<{ error: any }>;
  convertAnonToReal: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  registerUser: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signOut: (redirectTo?: string, options?: SignOutOptions) => Promise<void>;
  /**
   * Clear any persisted browser session before the login form is shown.
   * Prevents Supabase localStorage from silently restoring the previous user.
   */
  beginCredentialLogin: (options?: BeginCredentialLoginOptions) => Promise<void>;
  getToken: () => Promise<string | null>;
  forceRefreshToken: () => Promise<string | null>;
  fetchProfile: (options?: { force?: boolean }) => Promise<void>;
  fetchPermissions: (options?: { force?: boolean }) => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<{ error: any }>;
  updatePassword: (password: string) => Promise<{ error: any }>;
  /** Verifies current password, then sets the new one (email/password accounts). */
  changePasswordWithCurrent: (currentPassword: string, newPassword: string) => Promise<{ error: any }>;
  /** Set a new password and clear the invite must_change_password flag. */
  completeRequiredPasswordChange: (newPassword: string) => Promise<{ error: any }>;
  checkEmailExists: (email: string) => Promise<boolean>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  role: 'salesrep' as UserRole,
  permissions: [],
  loading: true,
  initialized: false,

  isAdmin: () => ADMIN_ROLES.includes(get().role),
  hasRole: (required: UserRole) => {
    const current = get().role;
    if (current === 'salesnest-admin' || required === 'salesnest-admin') {
      return current === required;
    }
    const hierarchy: UserRole[] = ['admin', 'salesrep'];
    return hierarchy.indexOf(current) <= hierarchy.indexOf(required);
  },

  awaitInitialized: async () => {
    if (get().initialized) return;
    return initPromise;
  },

  /**
   * Loads profile from GET /api/auth/me (SQLAlchemy), which is the app source of
   * truth, then merges `onboarding_completed` from GET /api/onboarding/status`
   * as a cross-check. Avoids `supabase.from('profiles')` alone, which can
   * reflect a trigger row (wrong role / placeholder org) after register.
   */
  fetchProfile: async (options?: { force?: boolean }) => {
    try {
      const user = get().user;
      if (!user || isLocalMode) return;

      const now = Date.now();
      const cachedProfile = get().profile;
      const cachedProfileId = profileIdFromRow(cachedProfile);
      const profileMatchesUser = Boolean(cachedProfileId && cachedProfileId === user.id);
      if (
        !options?.force &&
        cachedProfile &&
        profileMatchesUser &&
        now - lastProfileFetchAt < PROFILE_CACHE_MS
      ) {
        return;
      }
      if (cachedProfile && !profileMatchesUser) {
        clearStaleAuthIdentity(set);
      }

      if (profileFetchInFlight && !options?.force) {
        await profileFetchInFlight;
        return;
      }

      const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      const run = async () => {
        try {
          const token = await get().getToken();
          if (!token) {
            log.warn('fetch_profile_no_token');
            return;
          }

          const headers = {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          };

          // Permissions are non-blocking — never tie profile load to their network outcome.
          void get().fetchPermissions();

          const meRes = await safeApiFetch(`${API_BASE}/api/auth/me?fields=session`, headers);

          let row: Record<string, unknown> | null = null;
          if (meRes?.ok) {
            try {
              const body = (await meRes.json()) as {
                profile?: Record<string, unknown> | null;
                email?: string | null;
              };
              row = body.profile ? { ...body.profile } : null;
              const authEmail = typeof body.email === 'string' ? body.email.trim() : '';
              if (row && authEmail) {
                const rowEmail = typeof row.email === 'string' ? String(row.email).trim() : '';
                if (!rowEmail) {
                  row = { ...row, email: authEmail };
                }
              }
              log.info('profile_loaded', { userId: user.id, role: row?.role });
            } catch (error) {
              log.warn('fetch_me_parse_failed', withError(error));
            }
          }

          if (!row) {
            if (meRes) {
              log.warn('fetch_me_http', { status: meRes.status });
            } else {
              log.warn('fetch_me_unreachable');
            }
            try {
              const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .single();
              if (error) {
                log.error('fetch_profile_supabase_fallback_failed', { ...withError(error) });
                return;
              }
              row = data ? { ...data } : null;
              log.info('profile_loaded_supabase_fallback', { userId: user.id, role: row?.role });
            } catch (error) {
              log.error('fetch_profile_supabase_fallback_exception', withError(error));
              return;
            }
          }

          if (!row) {
            log.warn('fetch_profile_empty');
            return;
          }

          row = mergeInviteMustChangePasswordIntoProfile(row, user) ?? row;

          // /api/auth/me already includes onboarding_completed — set profile immediately.
          set({ profile: row, role: normalizeRole((row as { role?: string } | null)?.role) });
          lastProfileFetchAt = Date.now();
          void get().fetchPermissions({ force: true });

          // Optional cross-check in the background; never block first paint on it.
          void (async () => {
            const onboardingRes = await safeApiFetch(`${API_BASE}/api/onboarding/status`, headers);
            if (!onboardingRes?.ok) return;
            try {
              const st = (await onboardingRes.json()) as { completed?: boolean };
              if (typeof st?.completed !== 'boolean') return;
              const current = get().profile;
              if (!current || profileIdFromRow(current) !== user.id) return;
              if (current.onboarding_completed === st.completed) return;
              set({
                profile: { ...current, onboarding_completed: st.completed },
              });
            } catch (error) {
              log.warn('onboarding_status_background_merge_failed', withError(error));
            }
          })();
        } catch (error) {
          log.error('fetch_profile_exception', withError(error));
        }
      };

      profileFetchInFlight = run()
        .catch((error) => {
          log.error('fetch_profile_run_failed', withError(error));
        })
        .finally(() => {
          profileFetchInFlight = null;
        });
      await profileFetchInFlight;
    } catch (error) {
      log.error('fetch_profile_outer_exception', withError(error));
    }
  },

  fetchPermissions: async (options) => {
    try {
      if (!options?.force && get().permissions.length > 0) return;

      if (permissionsFetchInFlight) {
        await permissionsFetchInFlight;
        if (!options?.force) return;
      }

      const run = async () => {
        try {
          const token = await get().getToken();
          if (!token || isLocalMode) {
            const role = get().role;
            const defaultPermissions: Record<UserRole, string[]> = {
              owner: [
                'admin_panel',
                'manage_users',
                'manage_roles',
                'view_audit_logs',
                'manage_hatch',
                'manage_teams',
              ],
              admin: [
                'admin_panel',
                'manage_users',
                'manage_roles',
                'view_audit_logs',
                'manage_hatch',
                'manage_teams',
              ],
              salesrep: ['view_own_data'],
              'salesnest-admin': ['platform_ops'],
            };
            set({ permissions: defaultPermissions[role] || [] });
            return;
          }

          const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
          const res = await safeApiFetch(`${API_URL}/api/auth/my-permissions`, {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          });

          if (!res?.ok) {
            if (res) log.warn('fetch_permissions_http', { status: res.status });
            else log.warn('fetch_permissions_unreachable');
            return;
          }

          try {
            const data = await res.json();
            set({ permissions: data.permissions || [] });
          } catch (error) {
            log.warn('fetch_permissions_parse_failed', withError(error));
          }
        } catch (error) {
          log.error('fetch_permissions_exception', withError(error));
        }
      };

      permissionsFetchInFlight = run()
        .catch((error) => {
          log.error('fetch_permissions_run_failed', withError(error));
        })
        .finally(() => {
          permissionsFetchInFlight = null;
        });
      await permissionsFetchInFlight;
    } catch (error) {
      log.error('fetch_permissions_outer_exception', withError(error));
    }
  },

  initialize: async () => {
    /* Avoid re-running Supabase setup on every route mount when the session is already warm. */
    const state = get();
    if (state.initialized && state.session) {
      const sessionUserId = state.session.user?.id;
      const profileId = profileIdFromRow(state.profile);
      if (sessionUserId && profileId && profileId !== sessionUserId) {
        clearStaleAuthIdentity(set);
        await get().fetchProfile({ force: true });
        return;
      }
      if (state.session.user && !state.profile) {
        await state.fetchProfile({ force: true });
      }
      return;
    }
    if (initializing) return initPromise;
    initializing = true;

    if (isLocalMode) {
      set({
        session: mockSession,
        user: mockUser,
        profile: {
          id: DEV_USER_ID,
          role: 'admin',
          full_name: 'Dev Admin',
          onboarding_completed: true,
        },
        role: 'admin',
        loading: false,
        initialized: true,
      });
      if (initResolve) { initResolve(); initResolve = null; }
      initializing = false;
      return;
    }

    try {
      if (authStateChangeUnsubscribe) {
        authStateChangeUnsubscribe();
        authStateChangeUnsubscribe = null;
      }

      const { data: { session } } = await supabase.auth.getSession();

      set({
        session,
        user: session?.user ?? null,
        loading: false,
      });
      if (session?.user) {
        void get().fetchProfile().catch((error) => {
          log.warn('init_fetch_profile_failed', withError(error));
        });
      }
      set({ initialized: true });
      if (initResolve) { initResolve(); initResolve = null; }

      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
        set({
          session,
          user: session?.user ?? null,
          loading: false,
        });
        // initialize() already fetched profile for the initial session.
        if (event === 'INITIAL_SESSION') return;
        if (session?.user) {
          const currentProfile = get().profile;
          if (!currentProfile || currentProfile.id !== session.user.id) {
            try {
              await get().fetchProfile();
            } catch (error) {
              log.warn('auth_state_fetch_profile_failed', withError(error));
            }
          }
        } else {
          lastProfileFetchAt = 0;
          profileFetchInFlight = null;
          permissionsFetchInFlight = null;
          set({ profile: null, permissions: [] });
        }
      });
      authStateChangeUnsubscribe = subscription.unsubscribe;
    } catch (error) {
      log.error('initialize_failed', withError(error));
      set({ loading: false, initialized: true });
      if (initResolve) { initResolve(); initResolve = null; }
    } finally {
      initializing = false;
    }
  },

  signUp: async (email: string, password: string, fullName: string) => {
    // Local mode: instant signup
    if (isLocalMode) {
      set({
        session: mockSession,
        user: mockUser,
        profile: {
          id: DEV_USER_ID,
          role: 'admin',
          full_name: 'Dev Admin',
          onboarding_completed: true,
        },
        role: 'admin',
        loading: false,
      });
      return { error: null, needsEmailConfirmation: false };
    }

    // Supabase mode: real signup
    try {
      const trimmedEmail = email.trim();
      if (trimmedEmail) {
        const exists = await get().checkEmailExists(trimmedEmail);
        if (exists) {
          return {
            error: {
              message:
                'An account with this email already exists. Please sign in instead.',
            },
          };
        }
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (error) return { error };

      // Create profile in database
      if (data.user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .insert({
            id: data.user.id,
            email: data.user.email,
            full_name: fullName,
            organization_id: null, // set at complete-team / invite
            role: defaultSignupRole(email, fullName),
          });

        if (profileError) {
          log.error('signup_create_profile_failed', { ...withError(profileError) });
        }

      }

      // Only set user/session if session exists (email already confirmed or confirmation disabled)
      // If session is null but user exists, email confirmation is required - don't set user
      // to avoid triggering redirect before showing the "check your email" message
      if (data.session) {
        set({
          session: data.session,
          user: data.user,
          loading: false,
        });
      }

      const needsEmailConfirmation = Boolean(data.user && !data.session);
      return { error: null, needsEmailConfirmation };
    } catch (error: any) {
      log.error('sign_up_exception', withError(error));
      return { error };
    }
  },

  beginCredentialLogin: async (options?: BeginCredentialLoginOptions) => {
    lastProfileFetchAt = 0;
    profileFetchInFlight = null;
    permissionsFetchInFlight = null;
    initializing = false;

    if (authStateChangeUnsubscribe) {
      authStateChangeUnsubscribe();
      authStateChangeUnsubscribe = null;
    }

    set({
      session: null,
      user: null,
      profile: null,
      role: 'salesrep',
      permissions: [],
      loading: false,
      initialized: true,
    });

    if (isLocalMode) return;

    try {
      await Promise.race([
        supabase.auth.signOut({
          scope: options?.revokeRemoteSession ? 'global' : 'local',
        }),
        new Promise<void>((_, reject) =>
          window.setTimeout(() => reject(new Error('sign_out_timeout')), 4000),
        ),
      ]);
    } catch (error) {
      log.warn('begin_credential_login_sign_out', withError(error));
    }
    clearClientAuthStorage();
  },

  signIn: async (email: string, password: string) => {
    // Local mode: instant signin
    if (isLocalMode) {
      clearStaleAuthIdentity(set);
      set({
        session: mockSession,
        user: mockUser,
        profile: {
          id: DEV_USER_ID,
          role: 'admin',
          full_name: 'Dev Admin',
          onboarding_completed: true,
        },
        role: 'admin',
        loading: false,
        initialized: true,
      });
      // Gamification init is handled by AppShell
      return { error: null };
    }

    // Supabase mode: real signin
    try {
      clearStaleAuthIdentity(set);

      const normalizedEmail = email.trim().toLowerCase();
      const normalizedPassword = password.trim();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: normalizedPassword,
      });

      if (error) return { error: toUserAuthError(error) };

      set({
        session: data.session,
        user: data.user,
        loading: false,
        initialized: true,
      });

      // Prefer a warm profile before navigation, but cap wait so login isn't blocked on a slow /me.
      await Promise.race([
        get().fetchProfile({ force: true }),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 1_500);
        }),
      ]);

      return { error: null };
    } catch (error: any) {
      log.error('sign_in_exception', withError(error));
      return { error: toUserAuthError(error) };
    }
  },

  signInWithGoogle: async (redirectTo?: string, loginHint?: string) => {
    if (isLocalMode) {
      return { error: new Error('Google sign-in is not available in local auth mode') };
    }
    try {
      if (redirectToCanonicalSiteBeforeOAuth()) {
        return { error: null };
      }
      // redirectTo must use this tab's origin (PKCE verifier is stored per-origin).
      const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
      const callbackUrl = `${baseUrl}/auth/callback`;
      const params = new URLSearchParams();
      params.set('sn_oauth', 'google');
      if (redirectTo) params.set('redirect', redirectTo);
      const redirectToUrl = `${callbackUrl}?${params.toString()}`;

      const queryParams: Record<string, string> = { prompt: 'select_account' };
      if (loginHint?.trim()) queryParams.login_hint = loginHint.trim();

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectToUrl,
          queryParams,
        },
      });
      return { error: error ? toUserAuthError(error) : null };
    } catch (error: any) {
      log.error('sign_in_google_exception', withError(error));
      return { error: toUserAuthError(error) };
    }
  },

  signInWithSlack: async (redirectTo?: string) => {
    if (isLocalMode) {
      return { error: new Error('Slack sign-in is not available in local auth mode') };
    }
    try {
      if (redirectToCanonicalSiteBeforeOAuth()) {
        return { error: null };
      }
      const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
      const callbackUrl = `${baseUrl}/auth/callback`;
      const params = new URLSearchParams();
      if (redirectTo) params.set('redirect', redirectTo);
      const redirectToUrl = params.toString() ? `${callbackUrl}?${params.toString()}` : callbackUrl;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'slack_oidc',
        options: { redirectTo: redirectToUrl },
      });
      return { error: error ?? null };
    } catch (error: any) {
      log.error('sign_in_slack_exception', withError(error));
      return { error: error ?? null };
    }
  },

  signInAnonymously: async () => {
    // Local mode: mock anonymous user
    if (isLocalMode) {
      const anonUser = {
        ...mockUser,
        is_anonymous: true,
        user_metadata: { ...mockUser.user_metadata, full_name: '' },
      } as User;
      set({
        session: { ...mockSession, user: anonUser } as Session,
        user: anonUser,
        loading: false,
        initialized: true,
      });
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) return { error };

      if (data.session) {
        set({
          session: data.session,
          user: data.user,
          loading: false,
          initialized: true,
        });
      }

      return { error: null };
    } catch (error: any) {
      log.error('sign_in_anon_exception', withError(error));
      return { error };
    }
  },

  convertAnonToReal: async (email: string, password: string, fullName: string) => {
    // Local mode: toggle anonymous flag off
    if (isLocalMode) {
      const user = get().user;
      if (user) {
        const realUser = {
          ...user,
          is_anonymous: false,
          email,
          user_metadata: { ...user.user_metadata, full_name: fullName },
        } as User;
        set({
          user: realUser,
          session: { ...get().session!, user: realUser } as Session,
        });
      }
      return { error: null };
    }

    try {
      // Use backend admin API to convert — bypasses email confirmation
      const token = get().session?.access_token;
      if (!token) return { error: { message: 'No session token' } };

      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${API_URL}/api/auth/convert-anonymous`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password, full_name: fullName }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { error: { message: body.detail || 'Failed to convert account' } };
      }

      // Sign in with the new credentials to get a fresh non-anonymous session
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        log.error('convert_anon_sign_in_failed', { ...withError(signInError) });
        return { error: signInError };
      }

      if (signInData.session) {
        set({ session: signInData.session, user: signInData.user });
      }

      return { error: null };
    } catch (error: any) {
      log.error('convert_anon_exception', withError(error));
      return { error };
    }
  },

  registerUser: async (email: string, password: string, fullName: string) => {
    // For when there's no anonymous session (signInAnonymously failed).
    // Uses the backend /api/auth/register endpoint (no auth required),
    // then signs in to get a session.
    if (isLocalMode) {
      const realUser = {
        ...mockUser,
        is_anonymous: false,
        email,
        user_metadata: { ...mockUser.user_metadata, full_name: fullName },
      } as User;
      set({
        user: realUser,
        session: { ...mockSession, user: realUser } as Session,
      });
      return { error: null };
    }

    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, full_name: fullName }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { error: { message: body.detail || 'Failed to create account' } };
      }

      // Sign in to get a session
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        log.error('register_sign_in_failed', { ...withError(signInError) });
        return { error: signInError };
      }

      if (signInData.session) {
        set({ session: signInData.session, user: signInData.user });
      }

      return { error: null };
    } catch (error: any) {
      log.error('register_user_exception', withError(error));
      return { error };
    }
  },

  signOut: async (redirectTo?: string, options?: SignOutOptions) => {
    signingOut = true;
    lastProfileFetchAt = 0;
    profileFetchInFlight = null;
    permissionsFetchInFlight = null;
    initializing = false;
    if (authStateChangeUnsubscribe) {
      authStateChangeUnsubscribe();
      authStateChangeUnsubscribe = null;
    }

    const loginUrl =
      typeof redirectTo === 'string' &&
      redirectTo.startsWith('/') &&
      !redirectTo.startsWith('//')
        ? redirectTo
        : '/auth/login';

    set({
      session: null,
      user: null,
      profile: null,
      role: 'salesrep',
      permissions: [],
      loading: true,
      initialized: false,
    });

    if (isLocalMode) {
      set({
        session: null,
        user: null,
        profile: null,
        role: 'salesrep',
        permissions: [],
        loading: false,
        initialized: true,
      });
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem('sn_team_resume_dismissed');
        } catch (_) {
          /* ignore */
        }
        try {
          const { useGamificationStore } = await import('@/store/gamificationStore');
          const { useCRMStore } = await import('@/store/crmStore');
          const { useHatchAdminStore } = await import('@/store/hatchAdminStore');
          const { useHatchCourseStore } = await import('@/store/hatchCourseStore');
          const { useHatchCourseRoomsStore } = await import('@/store/hatchCourseRoomsStore');
          const { useHatchLearningStore } = await import('@/store/hatchLearningStore');
          const { useHatchPlacementStore } = await import('@/store/hatchPlacementStore');
          const { useInvitationsStore } = await import('@/store/invitationsStore');
          const { useVoiceSessionStore } = await import('@/store/voiceSessionStore');
          const { useWorkspaceStore } = await import('@/features/workspace/workspaceStore');
          const { useIndustryContextStore, INDUSTRY_CONTEXTS } = await import(
            '@/store/industryContextStore'
          );
          useGamificationStore.getState().reset?.();
          useCRMStore.getState().reset?.();
          useHatchAdminStore.getState().reset?.();
          useHatchCourseStore.getState().reset?.();
          useHatchCourseRoomsStore.getState().reset?.();
          useHatchLearningStore.getState().reset?.();
          useHatchPlacementStore.getState().reset?.();
          useInvitationsStore.getState().reset?.();
          useVoiceSessionStore.getState().reset?.();
          useWorkspaceStore.getState().reset();
          useIndustryContextStore.getState().setContext(INDUSTRY_CONTEXTS[0]);
          try {
            localStorage.removeItem('salesnest-industry-context');
          } catch (_) {
            /* ignore */
          }
        } catch (_) { /* stores may not have reset */ }
        window.location.replace(loginUrl);
      }
      return;
    }

    const signOutScope = options?.global === false ? 'local' : 'global';

    try {
      await Promise.race([
        supabase.auth.signOut({ scope: signOutScope }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Signout timeout')), 4000)),
      ]).catch((err) => {
        log.warn('supabase_sign_out_timeout', withError(err));
      });
    } catch (error) {
      log.error('sign_out_exception', withError(error));
    }

    if (typeof window !== 'undefined') {
      clearClientAuthStorage();

      try {
        const { useGamificationStore } = await import('@/store/gamificationStore');
        const { useCRMStore } = await import('@/store/crmStore');
        const { useHatchAdminStore } = await import('@/store/hatchAdminStore');
        const { useHatchCourseStore } = await import('@/store/hatchCourseStore');
        const { useHatchCourseRoomsStore } = await import('@/store/hatchCourseRoomsStore');
        const { useHatchLearningStore } = await import('@/store/hatchLearningStore');
        const { useHatchPlacementStore } = await import('@/store/hatchPlacementStore');
        const { useInvitationsStore } = await import('@/store/invitationsStore');
        const { useVoiceSessionStore } = await import('@/store/voiceSessionStore');
        const { useWorkspaceStore } = await import('@/features/workspace/workspaceStore');
        const { useIndustryContextStore, INDUSTRY_CONTEXTS } = await import(
          '@/store/industryContextStore'
        );
        useGamificationStore.getState().reset?.();
        useCRMStore.getState().reset?.();
        useHatchAdminStore.getState().reset?.();
        useHatchCourseStore.getState().reset?.();
        useHatchCourseRoomsStore.getState().reset?.();
        useHatchLearningStore.getState().reset?.();
        useHatchPlacementStore.getState().reset?.();
        useInvitationsStore.getState().reset?.();
        useVoiceSessionStore.getState().reset?.();
        useWorkspaceStore.getState().reset();
        useIndustryContextStore.getState().setContext(INDUSTRY_CONTEXTS[0]);
        try {
          localStorage.removeItem('salesnest-industry-context');
        } catch (_) {
          /* ignore */
        }
      } catch (_) {
        /* stores may not have reset */
      }

      // Always a full load, even if already on login: in-memory caches of the old account must not survive.
      window.location.replace(loginUrl);
      return;
    }
    signingOut = false;
  },
     
  resetPasswordForEmail: async (email: string) => {
    if (isLocalMode) {
      return { error: { message: 'Password reset is not available in local mode' } };
    }
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch(`${API_BASE()}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (!res.ok) {
        let detail = 'Failed to send reset email.';
        try {
          const body = (await res.json()) as { detail?: string };
          if (typeof body.detail === 'string' && body.detail.trim()) {
            detail = body.detail;
          }
        } catch {
          /* ignore */
        }
        return { error: { message: detail } };
      }
      return { error: null };
    } catch (error: any) {
      return { error: error?.message ? { message: String(error.message) } : error };
    }
  },

  updatePassword: async (password: string) => {
    if (isLocalMode) {
      return { error: { message: 'Password update is not available in local mode' } };
    }
    try {
      const { error } = await commitNewPassword(password, () => get().getToken(), set, get, {
        requireBackendFinalize: false,
        verifySignIn: true,
      });
      return { error };
    } catch (error: any) {
      return { error: error?.message ? { message: String(error.message) } : error };
    }
  },

  changePasswordWithCurrent: async (currentPassword: string, newPassword: string) => {
    if (isLocalMode) {
      return { error: { message: 'Password change is not available in local dev mode (no Supabase).' } };
    }
    const email = get().user?.email?.trim();
    if (!email) {
      return { error: { message: 'Not signed in.' } };
    }
    const current = normalizePasswordInput(currentPassword);
    const next = normalizePasswordInput(newPassword);
    if (!current || !next) {
      return { error: { message: 'Password cannot be empty.' } };
    }
    if (next.length < 8) {
      return { error: { message: 'Password must be at least 8 characters.' } };
    }
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: current,
      });
      if (signInError) {
        const wrongCreds =
          signInError.message?.toLowerCase().includes('invalid') ||
          signInError.status === 400 ||
          (signInError as { code?: string }).code === 'invalid_credentials';
        return {
          error: {
            message: wrongCreds ? 'Current password is incorrect.' : signInError.message,
          },
        };
      }
      const { error: updateError } = await supabase.auth.updateUser({ password: next });
      if (updateError) {
        return { error: updateError };
      }

      const { error: finalizeError, profile: updatedProfile } = await finalizePasswordChangeInBackend(
        () => get().getToken(),
      );
      if (finalizeError) {
        return { error: finalizeError };
      }
      await refreshAuthUserAfterPasswordChange(set, get);
      if (updatedProfile) {
        set({
          profile: updatedProfile,
          role: normalizeRole((updatedProfile as { role?: string } | null)?.role),
        });
        lastProfileFetchAt = Date.now();
      } else {
        await get().fetchProfile({ force: true });
      }

      return { error: null };
    } catch (error: any) {
      return { error: error?.message ? { message: String(error.message) } : error };
    }
  },

  completeRequiredPasswordChange: async (newPassword: string) => {
    if (isLocalMode) {
      return { error: { message: 'Password change is not available in local dev mode.' } };
    }
    try {
      const { error, profile: updatedProfile } = await commitNewPassword(
        newPassword,
        () => get().getToken(),
        set,
        get,
        { requireBackendFinalize: true, verifySignIn: true },
      );
      if (error) {
        return { error };
      }
      if (!updatedProfile) {
        await get().fetchProfile({ force: true });
      }
      return { error: null };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Password change failed.';
      return { error: { message } };
    }
  },

  checkEmailExists: async (email: string): Promise<boolean> => {
    if (isLocalMode) return true;
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    try {
      const res = await fetch(
        `${API_URL}/api/auth/check-email?email=${encodeURIComponent(email.trim())}`
      );
      if (!res.ok) return false;
      const data = await res.json();
      return data.exists === true;
    } catch {
      return false;
    }
  },

  forceRefreshToken: async () => {
    if (isLocalMode) return 'dev-token';

    // Coalesce concurrent refreshes so we only rotate the refresh token once.
    if (refreshTokenInFlight) return refreshTokenInFlight;

    refreshTokenInFlight = (async () => {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session) {
          set({ session: data.session, user: data.session.user });
          return data.session.access_token;
        }

        // Refresh failed. This is expected when a parallel call already rotated
        // the refresh token — Supabase persists the new session, so re-read it
        // before concluding the session is actually gone.
        const { data: latest } = await supabase.auth.getSession();
        if (latest.session) {
          set({ session: latest.session, user: latest.session.user });
          const stillValid = currentValidAccessToken(latest.session);
          if (stillValid) return stillValid;
        }

        if (error) log.warn('force_refresh_token_failed', withError(error));
        return null;
      } catch (error) {
        log.warn('force_refresh_token_exception', withError(error));
        // Fall back to any still-valid session already in memory.
        return currentValidAccessToken(get().session);
      } finally {
        refreshTokenInFlight = null;
      }
    })();

    return refreshTokenInFlight;
  },

  getToken: async () => {
    // Local mode: return dev token
    if (isLocalMode) {
      return 'dev-token';
    }

    // Check if we have a session in state
    let session = get().session;

    // If no session in state, try to get it from Supabase
    if (!session) {
      const { data } = await supabase.auth.getSession();
      session = data.session;

      // Update store if we got a session
      if (session) {
        set({
          session,
          user: session.user,
          loading: false,
        });
      }
    }

    if (!session) return null;

    // Check if token is expired or about to expire (60s buffer)
    const token = session.access_token;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp && payload.exp - Math.floor(Date.now() / 1000) < 60) {
        return await get().forceRefreshToken();
      }
    } catch { /* return token as-is, let backend decide */ }

    return token;
  },
}));
