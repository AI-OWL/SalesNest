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

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  initialized: boolean;

  // Actions
  initialize: () => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  loading: true,
  initialized: false,

  initialize: async () => {
    // Local mode: auto-login with mock user
    if (isLocalMode) {
      set({
        session: mockSession,
        user: mockUser,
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

      // Listen for auth changes
      supabase.auth.onAuthStateChange((_event, session) => {
        set({
          session,
          user: session?.user ?? null,
          loading: false,
        });
      });
    } catch (error) {
      console.error('Error initializing auth:', error);
      set({ loading: false, initialized: true });
    }
  },

  signUp: async (email: string, password: string, fullName: string) => {
    // Local mode: instant signup
    if (isLocalMode) {
      set({
        session: mockSession,
        user: mockUser,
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
        set({
          session: data.session,
          user: data.user,
          loading: false,
        });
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
      set({
        session: mockSession,
        user: mockUser,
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
    // Local mode: just clear state
    if (isLocalMode) {
      set({
        session: null,
        user: null,
        loading: false,
      });
      return;
    }

    // Supabase mode: real signout
    try {
      // Sign out from Supabase (clears server session)
      await supabase.auth.signOut({ scope: 'global' });

      // Clear local state
      set({
        session: null,
        user: null,
        loading: false,
      });

      // Force clear any cached auth data from localStorage
      if (typeof window !== 'undefined') {
        // Remove Supabase auth keys
        const keysToRemove = Object.keys(localStorage).filter(
          key => key.startsWith('sb-') || key.includes('supabase')
        );
        keysToRemove.forEach(key => localStorage.removeItem(key));
      }
    } catch (error) {
      console.error('Sign out error:', error);
      // Even if signOut fails, clear local state
      set({
        session: null,
        user: null,
        loading: false,
      });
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
}));
