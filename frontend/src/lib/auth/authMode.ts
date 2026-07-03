/**
 * Shared client + server (NEXT_PUBLIC_* only).
 * Must stay in sync with auth store behavior for local vs Supabase.
 */
const explicitAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE

/**
 * Local/mock auth (dev@localhost, any password) — opt-in only via NEXT_PUBLIC_AUTH_MODE=local.
 * Without Supabase env vars, login uses real Supabase and fails until .env.local is configured.
 */
export const isLocalMode = explicitAuthMode === 'local'
