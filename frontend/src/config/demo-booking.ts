/**
 * Cal.com booking config for marketing "Book a demo".
 * Prefer NEXT_PUBLIC_CAL_LINK (path-style), e.g. "info-salesnest/demo".
 * Falls back to NEXT_PUBLIC_DEMO_BOOKING_URL (full URL or path) for existing deployments.
 */

export const CAL_NAMESPACE = 'demo' as const

export const CAL_CONFIG = {
  layout: 'month_view' as const,
  hideEventTypeDetails: false,
}

/** Normalize a full Cal.com URL or raw path into the embed `calLink` form. */
export function normalizeCalLink(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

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
    }

    return path || null
  } catch {
    return trimmed.replace(/^\/+/, '') || null
  }
}

export function getCalLink(): string | null {
  const primary = process.env.NEXT_PUBLIC_CAL_LINK?.trim()
  if (primary) return normalizeCalLink(primary)

  const legacy = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL?.trim()
  if (legacy) return normalizeCalLink(legacy)

  return null
}

export function isDemoBookingConfigured(): boolean {
  return Boolean(getCalLink())
}
