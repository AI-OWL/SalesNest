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

// Local mock auth is opt-in only (NEXT_PUBLIC_AUTH_MODE=local). Otherwise require Supabase env at build/runtime.
if (!hasSupabaseEnv && explicitAuthMode !== 'local') {
  if (explicitAuthMode === 'supabase' || process.env.NODE_ENV === 'production') {
    throw new Error(
      'Supabase auth requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env.local.'
    );
  }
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
