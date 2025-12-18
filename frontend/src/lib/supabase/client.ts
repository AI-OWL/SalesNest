/**
 * Supabase Client Configuration
 *
 * Creates and exports a configured Supabase client for auth and database operations
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const hasSupabaseEnv = Boolean(supabaseUrl) && Boolean(supabaseAnonKey);
const explicitAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE; // 'local' | 'supabase' (optional)
const forceSupabase = explicitAuthMode === 'supabase';

// Default behavior: if Supabase env vars are missing, fall back to local auth
// unless the user explicitly forces Supabase mode.
const isLocalAuthMode = explicitAuthMode === 'local' || (!hasSupabaseEnv && !forceSupabase);

// In local auth mode we don't require Supabase keys (authStore bypasses Supabase entirely),
// but the module is still imported during SSR, so we must not throw here.
if (!hasSupabaseEnv && forceSupabase) {
  throw new Error(
    'Supabase auth mode is enabled but Supabase env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env.local.'
  );
}

const resolvedUrl = supabaseUrl || 'http://localhost:54321';
const resolvedAnonKey = supabaseAnonKey || 'local-dev-anon-key';

if (!resolvedUrl || !resolvedAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env.local (or set NEXT_PUBLIC_AUTH_MODE=local for local-auth dev).'
  );
}

export const supabase = createClient(resolvedUrl, resolvedAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
