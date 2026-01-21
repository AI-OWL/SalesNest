/**
 * Auth Store
 *
 * Manages user authentication state using Supabase Auth
 * Supports local dev mode that bypasses Supabase
 */

import { create } from 'zustand';
import { supabase } from '@/lib/supabase/client';
import { User, Session } from '@supabase/supabase-js';
import { useGamificationStore } from './gamificationStore';
import { Flashlight } from 'lucide-react';

// Check if we're in local auth mode
const hasSupabaseEnv =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const explicitAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE; // 'local' | 'supabase' (optional)
const forceSupabase = explicitAuthMode === 'supabase';

// Dev-friendly behavior: if Supabase env vars are missing, fall back to local auth
// unless the user explicitly forces Supabase mode.
const isLocalMode = explicitAuthMode === 'local' || (!hasSupabaseEnv && !forceSupabase);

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

export type UserRole = 'superadmin' | 'admin' | 'manager' | 'salesrep';

function normalizeRole(rawRole: unknown): UserRole {
  const value = String(rawRole ?? '').trim().toLowerCase();
  if (value === 'superadmin') return 'superadmin';
  if (value === 'admin') return 'admin';
  if (value === 'manager') return 'manager';
  if (value === 'salesrep') return 'salesrep';
  // legacy
  if (value === 'user' || value === 'rep') return 'salesrep';
  return 'salesrep';
}

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: any | null;
  role: UserRole | null;
  devRole: UserRole; // local-auth only: simulate selected role
  loading: boolean;
  initialized: boolean;

  // Actions
  initialize: () => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
  fetchProfile: () => Promise<void>;
  isAdmin: () => boolean;
  hasRole: (role: UserRole | UserRole[]) => boolean;
  setDevRole: (role: UserRole) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  role: null,
  devRole: 'superadmin',
  loading: true,
  initialized: false,

  fetchProfile: async () => {
    const user = get().user;
    if (!user || isLocalMode) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error fetching profile:', error);
        return;
      }
      console.log(' Profile fetched:', data);  

      const role = normalizeRole(data?.role);
      set({ profile: data, role });
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  },

  initialize: async () => {
    // Local mode: auto-login with mock user
    if (isLocalMode) {
      const devRole = get().devRole || 'superadmin';
      set({
        session: mockSession,
        user: mockUser,
        profile: { onboarding_completed: false, role: devRole },
        role: devRole,
        loading: false,
        initialized: true,
      });
      return;
    }

    // Supabase mode: real auth
    try {
      // Get initial session
      const { data: { session } } = await supabase.auth.getSession();

      set({
        session,
        user: session?.user ?? null,
        loading: false,
        initialized: true,
      });
      if (session?.user) {
        await get().fetchProfile();
      } else {
        set({ role: null });
      }

      // Listen for auth changes
      supabase.auth.onAuthStateChange(async(_event, session) => {
        set({
          session,
          user: session?.user ?? null,
          loading: false,
        });
        if (session?.user) {
          await get().fetchProfile();
        } else {
          set({ profile: null, role: null });
        }
      });
    } catch (error) {
      console.error('Error initializing auth:', error);
      set({ loading: false, initialized: true });
    }
  },

  signUp: async (email: string, password: string, fullName: string) => {
    // Local mode: instant signup
    if (isLocalMode) {
      const devRole = get().devRole || 'superadmin';
      set({
        session: mockSession,
        user: mockUser,
        profile: { onboarding_completed: false, role: devRole },
        role: devRole,
        loading: false,
      });
      return { error: null };
    }

    // Supabase mode: real signup
    try {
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
              organization_id: null, // Can be set later
              role: 'salesrep', // Default role for new users
            });

        if (profileError) {
          console.error('Error creating profile:', profileError);
        }

        // Create default John Doe lead for new user
        const { error: leadError } = await supabase
          .from('leads')
          .insert({
            user_id: data.user.id,
            first_name: 'John',
            last_name: 'Doe',
            email: 'john.doe@example.com',
            phone: '+1 (555) 123-4567',
            company_name: 'Acme Corporation',
            job_title: 'VP of Sales',
            linkedin_url: 'https://linkedin.com/in/johndoe',
            source: 'manual',
            enrichment_status: 'pending',
          });

        if (leadError) {
          console.error('Error creating default lead:', leadError);
        }
      }

      // Only set user/session if session exists (email already confirmed or confirmation disabled)
      // If session is null but user exists, email confirmation is required - don't set user
      // to avoid triggering redirect before showing the "check your email" message
      if (data.session) {
        const role = normalizeRole(data.user?.user_metadata?.role);
        set({
          session: data.session,
          user: data.user,
          role,
          loading: false,
        });
        await get().fetchProfile();
      }

      return { error: null };
    } catch (error: any) {
      console.error('Sign up error:', error);
      return { error };
    }
  },

  signIn: async (email: string, password: string) => {
    // Local mode: instant signin
    if (isLocalMode) {
      const devRole = get().devRole || 'superadmin';
      set({
        session: mockSession,
        user: mockUser,
        profile: { onboarding_completed: false, role: devRole },
        role: devRole,
        loading: false,
      });
      // Trigger gamification initialization after signin
      setTimeout(() => {
        const { initialize } = useGamificationStore.getState();
        initialize().catch(err => console.error('Failed to initialize gamification:', err));
      }, 500);
      return { error: null };
    }

    // Supabase mode: real signin
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) return { error };

      // Fetch profile to get role
      await get().fetchProfile();
      
      set({
        session: data.session,
        user: data.user,
        loading: false,
      });

      // Trigger gamification initialization after signin to get XP and streak updates
      setTimeout(() => {
        const { initialize } = useGamificationStore.getState();
        initialize().catch(err => console.error('Failed to initialize gamification:', err));
      }, 500);

      return { error: null };
    } catch (error: any) {
      console.error('Sign in error:', error);
      return { error };
    }
  },

signOut: async () => {
  console.log('signOut function called');
  
  // Immediately set loading to true to prevent rendering issues
  set({ loading: true });
  
  // Local mode: just clear state
  if (isLocalMode) {
    console.log(' Local mode - clearing state');
    set({
      session: null,
      user: null,
      profile: null,
      loading: false,
    });
    console.log(' Local mode sign out complete');
    
    // Redirect to login
    if (typeof window !== 'undefined') {
      window.location.href = '/auth/login';
    }
    return;
  }

  // Supabase mode: real signout
  try {
    console.log(' Supabase mode - signing out');
    
    // Try to sign out from Supabase with a timeout
    const signOutPromise = supabase.auth.signOut({ scope: 'global' });
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Signout timeout')), 3000)
    );
    
    await Promise.race([signOutPromise, timeoutPromise]).catch(err => {
      console.warn(' Supabase signOut failed or timed out:', err);
    });

  } catch (error) {
    console.error('Sign out error:', error);
  } finally {
    // ALWAYS clear state and redirect
    set({
      session: null,
      user: null,
      profile: null,
      role: null,
      loading: true,  // Keep loading true during redirect
    });

    if (typeof window !== 'undefined') {
      // Clear localStorage
      const keysToRemove = Object.keys(localStorage).filter(
        key => key.startsWith('sb-') || key.includes('supabase')
      );
      keysToRemove.forEach(key => localStorage.removeItem(key));
      
      console.log('Redirecting to login...');
      // Use replace instead of href for cleaner redirect
      window.location.replace('/auth/login');
    }
  }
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

    return session.access_token;
  },

  isAdmin: () => {
    const role = get().role;
    return role === 'admin' || role === 'superadmin';
  },

  hasRole: (requiredRole: UserRole | UserRole[]) => {
    const role = get().role;
    if (!role) return false;
    if (Array.isArray(requiredRole)) {
      return requiredRole.includes(role);
    }
    return role === requiredRole;
  },

  setDevRole: (role: UserRole) => {
    set({ devRole: role });
    // If already authenticated in local mode, update effective role immediately
    if (isLocalMode && get().user && get().session) {
      set({ role, profile: { ...(get().profile || {}), role } });
    }
  },
}));
