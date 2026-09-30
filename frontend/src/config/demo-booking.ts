/**
 * Cal.com booking config for marketing "Book a demo".
 * Prefer NEXT_PUBLIC_CAL_LINK (path-style), e.g. "info-salesnest/demo".
 * Falls back to NEXT_PUBLIC_DEMO_BOOKING_URL (full URL or path) for existing deployments.
 */

export const CAL_NAMESPACE = 'demo' as const

/** Public booking path used in CI and production when the env var is unset. */
const DEFAULT_CAL_LINK = 'info-salesnest/demo'

export const CAL_CONFIG = {
  layout: 'month_view' as const,
  hideEventTypeDetails: false,
}

/**
 * Normalize a full Cal.com URL or raw path into the embed `calLink` form.
 * Returns null for non-Cal.com hosts so a legacy/incorrect URL (e.g. Calendly)
 * is never mistaken for a valid Cal embed path.
 */
export function normalizeCalLink(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Path-style input (no protocol) — treat as a Cal link path.
  if (!/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^\/+/, '') || null
  }

  try {
    const url = new URL(trimmed)
    const host = url.hostname.replace(/^www\./i, '').toLowerCase()
    const path = url.pathname.replace(/^\/+|\/+$/g, '')

    if (host === 'cal.com' || host === 'app.cal.com') {
      return path || null
    }

    if (host.endsWith('.cal.com')) {
      const subdomain = host.slice(0, -'.cal.com'.length)
      if (subdomain && subdomain !== 'app' && subdomain !== 'www') {
        return path ? `${subdomain}/${path}` : subdomain
      }
      return path || null
    }

    // Not a Cal.com host (e.g. Calendly) — not embeddable as a Cal link.
    return null
  } catch {
    return null
  }
}

export function getCalLink(): string | null {
  const primary = process.env.NEXT_PUBLIC_CAL_LINK?.trim()
  if (primary) return normalizeCalLink(primary)

  const legacy = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL?.trim()
  if (legacy) return normalizeCalLink(legacy)

  return DEFAULT_CAL_LINK
}

export function isDemoBookingConfigured(): boolean {
  return Boolean(getCalLink())
}