import { Phone, MessageCircle, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CallCaptureProviderId } from '@/features/call-capture/api'

export type CallCaptureProviderMeta = {
  label: string
  icon: LucideIcon
  iconWrap: string
  iconColor: string
  authLabel: string
  techStack: string
}

export const CALL_CAPTURE_PROVIDER_META: Record<CallCaptureProviderId, CallCaptureProviderMeta> = {
  google_meet: {
    label: 'Google Meet',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(34,197,94)_14%,var(--s3))]',
    iconColor: 'text-green-400',
    authLabel: 'OAuth 2.0 (Google Workspace)',
    techStack: 'Calendar API webhooks + Recall.ai',
  },
  zoom: {
    label: 'Zoom',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(59,130,246)_14%,var(--s3))]',
    iconColor: 'text-blue-400',
    authLabel: 'OAuth 2.0',
    techStack: 'Zoom API + Recall.ai',
  },
  webex: {
    label: 'Webex',
    icon: Video,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(99,102,241)_14%,var(--s3))]',
    iconColor: 'text-indigo-400',
    authLabel: 'OAuth 2.0',
    techStack: 'Webex API + Recall.ai',
  },
  twilio_voice: {
    label: 'Mobile & landline',
    icon: Phone,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_14%,var(--s3))]',
    iconColor: 'text-amber-400',
    authLabel: 'Virtual SaaS number',
    techStack: 'Twilio / Telnyx CPaaS',
  },
  whatsapp: {
    label: 'WhatsApp calls',
    icon: MessageCircle,
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(34,197,94)_14%,var(--s3))]',
    iconColor: 'text-emerald-400',
    authLabel: 'Webhook / native plugin',
    techStack: 'Twilio WhatsApp Business API',
  },
}

export function callCaptureProviderMeta(id: CallCaptureProviderId): CallCaptureProviderMeta {
  return CALL_CAPTURE_PROVIDER_META[id]
}
