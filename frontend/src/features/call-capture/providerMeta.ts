import { Phone, MessageCircle, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CallCaptureProviderId } from '@/features/call-capture/api'

export type CallCaptureProviderMeta = {
  label: string
  initials: string
  icon: LucideIcon
  iconWrap: string
  iconColor: string
  logoColor: string
  logoBg: string
  logoBorder: string
  authLabel: string
  techStack: string
}

export const CALL_CAPTURE_PROVIDER_META: Record<CallCaptureProviderId, CallCaptureProviderMeta> = {
  google_meet: {
    label: 'Google Meet',
    initials: 'GM',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(34,197,94)_14%,var(--s3))]',
    iconColor: 'text-green-400',
    logoColor: '#34d399',
    logoBg: 'color-mix(in oklab, rgb(34 197 94) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(34 197 94) 28%, transparent)',
    authLabel: 'OAuth 2.0 (Google Workspace)',
    techStack: 'Calendar API webhooks + Recall.ai',
  },
  zoom: {
    label: 'Zoom',
    initials: 'ZM',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(59,130,246)_14%,var(--s3))]',
    iconColor: 'text-blue-400',
    logoColor: '#60a5fa',
    logoBg: 'color-mix(in oklab, rgb(59 130 246) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(59 130 246) 28%, transparent)',
    authLabel: 'OAuth 2.0',
    techStack: 'Zoom API + Recall.ai',
  },
  webex: {
    label: 'Webex',
    initials: 'WX',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(99,102,241)_14%,var(--s3))]',
    iconColor: 'text-indigo-400',
    logoColor: '#818cf8',
    logoBg: 'color-mix(in oklab, rgb(99 102 241) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(99 102 241) 28%, transparent)',
    authLabel: 'OAuth 2.0',
    techStack: 'Webex API + Recall.ai',
  },
  twilio_voice: {
    label: 'Mobile & landline',
    initials: 'PH',
    icon: Phone,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_14%,var(--s3))]',
    iconColor: 'text-amber-400',
    logoColor: '#fbbf24',
    logoBg: 'color-mix(in oklab, rgb(251 191 36) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(251 191 36) 28%, transparent)',
    authLabel: 'Virtual SaaS number',
    techStack: 'Twilio / Telnyx CPaaS',
  },
  whatsapp: {
    label: 'WhatsApp calls',
    initials: 'WA',
    icon: MessageCircle,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(34,197,94)_14%,var(--s3))]',
    iconColor: 'text-emerald-400',
    logoColor: '#34d399',
    logoBg: 'color-mix(in oklab, rgb(34 197 94) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(34 197 94) 28%, transparent)',
    authLabel: 'Webhook / native plugin',
    techStack: 'Twilio WhatsApp Business API',
  },
}

export function callCaptureProviderMeta(id: CallCaptureProviderId): CallCaptureProviderMeta {
  return CALL_CAPTURE_PROVIDER_META[id]
}
