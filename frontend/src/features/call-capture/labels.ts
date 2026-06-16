/** Shared, non-technical copy for call capture surfaces (nav + pages). */

export const CALL_CAPTURE_LINK = {
  navLabel: 'Link calls',
  pageTitle: 'Link your calls',
  pageSubtitle:
    'Connect how you talk to customers — video meetings or your phone. We join your calls, take notes, and help you get better after each conversation.',
} as const

export const CALL_CAPTURE_REVIEW = {
  navLabel: 'Call reviews',
  pageTitle: 'Review your calls',
  pageSubtitle:
    'See what went well, what to improve, and share feedback with your manager when you are ready.',
  emptyTitle: 'No calls to review yet',
  emptyBody: 'After your next call, your summary will show up here.',
  linkCta: 'Link your calls',
} as const

export const FRIENDLY_PROVIDER_COPY: Record<
  string,
  { tagline: string; group: 'video' | 'phone' }
> = {
  google_meet: {
    tagline: 'Google Calendar & Meet — we join your scheduled video calls.',
    group: 'video',
  },
  zoom: {
    tagline: 'Zoom meetings — we join and take notes for you.',
    group: 'video',
  },
  webex: {
    tagline: 'Webex meetings — we join and take notes for you.',
    group: 'video',
  },
  twilio_voice: {
    tagline: 'Your work mobile or landline — calls saved for review.',
    group: 'phone',
  },
  whatsapp: {
    tagline: 'WhatsApp voice calls — coming soon.',
    group: 'phone',
  },
}
