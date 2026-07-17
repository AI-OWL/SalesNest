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
  console.log('[DEMO-DEBUG] getCalLink() =', process.env.NEXT_PUBLIC_CAL_LINK)
  return process.env.NEXT_PUBLIC_CAL_LINK?.trim() || null
}

export function isDemoBookingConfigured(): boolean {
  const result = Boolean(getCalLink())
  console.log('[DEMO-DEBUG] isDemoBookingConfigured() =', result)
  return result
}