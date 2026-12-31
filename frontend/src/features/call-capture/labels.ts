/** Shared, non-technical copy for call capture surfaces (nav + pages). */

export const CALL_CAPTURE_LINK = {
  navLabel: 'Connect calls',
  pageTitle: 'Connect your calls',
  pageSubtitle:
    'Connect how you talk to customers, whether video meetings or your phone. We join your calls, take notes, and help you get better after each conversation.',
  scheduleTitle: 'Send the bot to a meeting',
  scheduleSubtitle:
    'Paste your Google Meet, Zoom, or Webex link. Our AI Insights Agent will join the call, take notes, and your summary will appear in Call coaching when the meeting ends.',
  meetingUrlPlaceholder: 'Paste your meeting link here',
  scheduleButton: 'Send bot to meeting',
  scheduling: 'Scheduling bot…',
  autoJoinGoogleMeetLabel: 'Auto join Google Calendar meetings',
  autoJoinGoogleMeetHint:
    'When on, we check your calendar every few minutes and send the bot to upcoming Meet calls automatically.',
  autoJoinEnabled: 'Auto join on',
  autoJoinDisabled: 'Auto join off',
  scheduleSuccessTitle: 'Bot scheduled',
  scheduleSuccessBody:
    'The AI Insights Agent will join when the meeting starts. After the call ends, we fetch the transcript and generate your summary automatically.',
  waitingForCallEnd: 'Bot is in the meeting. When you hang up, we will generate your insights here.',
  generatingInsights: 'Call ended. Generating your insights…',
  insightsReady: 'Your call coaching summary is ready.',
  viewInsights: 'Open call coaching',
} as const

export const CALL_CAPTURE_REVIEW = {
  navLabel: 'Call coaching',
  pageOverline: 'Coaching',
  pageTitle: 'Your review queue',
  pageTitleConnections: 'Team connections',
  pageSubtitle:
    'AI summaries from your recorded calls. Review what went well, note improvements, and release to your manager when ready.',
  pageSubtitleConnections:
    'See which reps have linked Gmail, Slack, Google Calendar, and other workspace tools. Nudge anyone who still needs to connect.',
  emptyTitle: 'No calls in your queue yet',
  emptyBody:
    'Connect a call provider in Integrations. After your next meeting or phone call, your coaching summary will show up here.',
  linkCta: 'Connect call providers',
  tabReviews: 'My reviews',
  tabConnections: 'Team connections',
} as const

export const FRIENDLY_PROVIDER_COPY: Record<
  string,
  { tagline: string; group: 'video' | 'phone' }
> = {
  google_meet: {
    tagline: 'Google Calendar & Meet. We join your scheduled video calls.',
    group: 'video',
  },
  zoom: {
    tagline: 'Zoom meetings. We join and take notes for you.',
    group: 'video',
  },
  webex: {
    tagline: 'Webex meetings. We join and take notes for you.',
    group: 'video',
  },
  twilio_voice: {
    tagline: 'Your work mobile or landline, with calls saved for review.',
    group: 'phone',
  },
  whatsapp: {
    tagline: 'WhatsApp voice calls, coming soon.',
    group: 'phone',
  },
}
