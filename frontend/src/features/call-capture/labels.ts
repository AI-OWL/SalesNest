/** Shared, non-technical copy for call capture surfaces (nav + pages). */

export const CALL_CAPTURE_LINK = {
  navLabel: 'Connect calls',
  pageTitle: 'Connect your calls',
  pageSubtitle:
    'Connect how you talk to customers — video meetings or your phone. We join your calls, take notes, and help you get better after each conversation.',
  scheduleTitle: 'Send the bot to a meeting',
  scheduleSubtitle:
    'Paste your Google Meet, Zoom, or Webex link. Our AI Insights Agent will join the call, take notes, and your summary will appear in Call insights when the meeting ends.',
  meetingUrlPlaceholder: 'Paste your meeting link here',
  scheduleButton: 'Send bot to meeting',
  scheduling: 'Scheduling bot…',
  autoJoinGoogleMeetLabel: 'Auto-join Google Calendar meetings',
  autoJoinGoogleMeetHint:
    'When on, we check your calendar every few minutes and send the bot to upcoming Meet calls automatically.',
  autoJoinEnabled: 'Auto-join on',
  autoJoinDisabled: 'Auto-join off',
  scheduleSuccessTitle: 'Bot scheduled',
  scheduleSuccessBody:
    'The AI Insights Agent will join when the meeting starts. After the call ends, we fetch the transcript and generate your summary automatically.',
  waitingForCallEnd: 'Bot is in the meeting. When you hang up, we will generate your insights here.',
  generatingInsights: 'Call ended — generating your insights…',
  insightsReady: 'Your call insights are ready.',
  viewInsights: 'View call insights',
} as const

export const CALL_CAPTURE_REVIEW = {
  navLabel: 'Call insights',
  pageTitle: 'Review your calls',
  pageSubtitle:
    'See what went well, what to improve, and share feedback with your manager when you are ready.',
  emptyTitle: 'No calls to review yet',
  emptyBody: 'After your next call, your summary will show up here.',
  linkCta: 'Connect in Integrations',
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
