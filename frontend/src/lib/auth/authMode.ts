/**
 * Shared client + server (NEXT_PUBLIC_* only).
 * Must stay in sync with auth store behavior for local vs Supabase.
 */
const hasSupabaseEnv =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

const explicitAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE
const forceSupabase = explicitAuthMode === 'supabase'

/** Local/mock auth: explicit `local`, or missing Supabase env without `supabase` override. */
export const isLocalMode = explicitAuthMode === 'local' || (!hasSupabaseEnv && !forceSupabase)
