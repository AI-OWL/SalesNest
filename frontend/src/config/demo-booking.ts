/**
 * Calendar booking for marketing "Book a demo".
 * Set `NEXT_PUBLIC_DEMO_BOOKING_URL` — e.g. `https://cal.com/your-team/30min`
 */

export type DemoBookingProvider = 'calcom' | 'calendly' | 'unknown'

export type ParsedDemoBooking = {
  provider: DemoBookingProvider
  /** Cal.com path after hostname, e.g. `team/30min` */
  calLink?: string
  calOrigin?: string
  /** Full iframe URL for Calendly or generic embeds */
  iframeUrl?: string
}

export type DemoBookingEmbedConfig = {
  theme: 'dark' | 'light'
  layout: 'month_view' | 'week_view' | 'column_view'
  brandColor: string
}

export const DEMO_BOOKING_EMBED_CONFIG: DemoBookingEmbedConfig = {
  theme: 'dark',
  layout: 'month_view',
  brandColor: '#4f8ef7',
}

export function getDemoBookingUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL?.trim()
  if (!raw) return null
  try {
    return new URL(raw).toString()
  } catch {
    return null
  }
}

export function parseDemoBooking(): ParsedDemoBooking | null {
  const raw = getDemoBookingUrl()
  if (!raw) return null

  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()

    if (host === 'cal.com' || host.endsWith('.cal.com')) {
      const calLink = url.pathname.replace(/^\/+|\/+$/g, '')
      if (!calLink) return null
      return {
        provider: 'calcom',
        calLink,
        calOrigin: url.origin,
      }
    }

    if (host.includes('calendly.com')) {
      if (!url.searchParams.has('embed')) url.searchParams.set('embed', 'true')
      if (!url.searchParams.has('hide_gdpr_banner')) {
        url.searchParams.set('hide_gdpr_banner', '1')
      }
      if (!url.searchParams.has('background_color')) {
        url.searchParams.set('background_color', '0a0a0a')
      }
      if (!url.searchParams.has('text_color')) {
        url.searchParams.set('text_color', 'ffffff')
      }
      if (!url.searchParams.has('primary_color')) {
        url.searchParams.set('primary_color', '4f8ef7')
      }
      return {
        provider: 'calendly',
        iframeUrl: url.toString(),
      }
    }

    if (!url.searchParams.has('embed')) url.searchParams.set('embed', 'true')
    return {
      provider: 'unknown',
      iframeUrl: url.toString(),
    }
  } catch {
    return null
  }
}

export function isDemoBookingConfigured(): boolean {
  return Boolean(parseDemoBooking())
}

/** @deprecated Use parseDemoBooking() */
export function getDemoBookingEmbedUrl(): string | null {
  const parsed = parseDemoBooking()
  if (!parsed) return null
  if (parsed.iframeUrl) return parsed.iframeUrl
  if (parsed.provider === 'calcom' && parsed.calLink) {
    const origin = parsed.calOrigin ?? 'https://cal.com'
    const url = new URL(`${origin}/${parsed.calLink}`)
    url.searchParams.set('embed', 'true')
    url.searchParams.set('theme', DEMO_BOOKING_EMBED_CONFIG.theme)
    url.searchParams.set('layout', DEMO_BOOKING_EMBED_CONFIG.layout)
    return url.toString()
  }
  return null
}
