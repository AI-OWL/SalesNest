/**
 * Cal.com booking config for marketing "Book a demo".
 * Set NEXT_PUBLIC_CAL_LINK, e.g. "info-salesnest/demo"
 */

export const CAL_NAMESPACE = 'demo' as const

export const CAL_CONFIG = {
  layout: 'month_view' as const,
  hideEventTypeDetails: false,
}

export function getCalLink(): string | null {
  return process.env.NEXT_PUBLIC_CAL_LINK?.trim() || null
}

export function isDemoBookingConfigured(): boolean {
  return Boolean(getCalLink())
}
