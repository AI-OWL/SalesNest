'use client'

import type { IconType } from 'react-icons'
import {
  SiAircall,
  SiConfluence,
  SiFathom,
  SiGmail,
  SiGoogle,
  SiGooglecalendar,
  SiGooglechat,
  SiGoogledrive,
  SiGooglemeet,
  SiHubspot,
  SiNotion,
  SiOkta,
  SiSalesforce,
  SiSlack,
  SiZoho,
  SiZoom,
} from 'react-icons/si'

const ICONS: Record<string, IconType> = {
  salesforce: SiSalesforce,
  hubspot: SiHubspot,
  zoho_crm: SiZoho,
  fathom: SiFathom,
  zoom_phone: SiZoom,
  zoom_meetings: SiZoom,
  aircall: SiAircall,
  google_calendar: SiGooglecalendar,
  google_meet: SiGooglemeet,
  google_workspace_sso: SiGoogle,
  slack: SiSlack,
  google_chat: SiGooglechat,
  gmail: SiGmail,
  google_drive: SiGoogledrive,
  notion: SiNotion,
  confluence: SiConfluence,
  okta_sso: SiOkta,
}

const MARK: Record<string, { bg: string; fg: string; path: string }> = {
  microsoft_dynamics: { bg: '#0B53CE', fg: '#fff', path: 'M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z' },
  pipedrive: { bg: '#017737', fg: '#fff', path: 'M12 3a6 6 0 0 0-6 6c0 4.5 6 12 6 12s6-7.5 6-12a6 6 0 0 0-6-6zm0 8.2A2.2 2.2 0 1 1 12 6.8a2.2 2.2 0 0 1 0 4.4z' },
  followupboss: { bg: '#B42318', fg: '#fff', path: 'M5 5h14v3H9v3h8v3H9v5H5V5z' },
  vinsolutions: { bg: '#1D4ED8', fg: '#fff', path: 'M4 16l4-9h3l1.5 4L14 7h3l4 9h-3.2l-.8-2H8l-.8 2H4zm5.2-4h5.6L12 8.2 9.2 12z' },
  gong: { bg: '#6D28D9', fg: '#fff', path: 'M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5V4z' },
  chorus: { bg: '#0F766E', fg: '#fff', path: 'M5 12a7 7 0 0 1 14 0h-2.5a4.5 4.5 0 0 0-9 0H5zm3 0a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0H8z' },
  clari_copilot: { bg: '#0F172A', fg: '#fff', path: 'M6 7h12v2H6V7zm0 4h8v2H6v-2zm0 4h12v2H6v-2z' },
  modjo: { bg: '#111827', fg: '#F59E0B', path: 'M5 16V8h3l4 5 4-5h3v8h-3v-4l-4 5-4-5v4H5z' },
  otter: { bg: '#1D4ED8', fg: '#fff', path: 'M7 8h10v8H7V8zm2 2v4h6v-4H9z' },
  fireflies: { bg: '#7C3AED', fg: '#FDE68A', path: 'M12 3l2 6h6l-5 4 2 6-5-4-5 4 2-6-5-4h6z' },
  ringcentral: { bg: '#FF8800', fg: '#fff', path: 'M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5V4z' },
  salesloft: { bg: '#00A3A1', fg: '#fff', path: 'M4 7h16v2H4V7zm0 4h12v2H4v-2zm0 4h16v2H4v-2z' },
  outreach: { bg: '#5B21B6', fg: '#fff', path: 'M4 12h10l-3-3 1.4-1.4L18.8 12l-6.4 6.4L11 17l3-3H4v-2z' },
  orum: { bg: '#111827', fg: '#fff', path: 'M6 6h12v12H6V6zm3 3v6h6V9H9z' },
  salesfinity: { bg: '#2563EB', fg: '#fff', path: 'M5 17l4-10h3l1.5 4L15 7h4l-5 10h-3l-1.4-4L9 17H5z' },
  dialpad: { bg: '#7C3AED', fg: '#fff', path: 'M7 7h3v3H7V7zm7 0h3v3h-3V7zM7 14h3v3H7v-3zm7 0h3v3h-3v-3z' },
  kixie: { bg: '#0F766E', fg: '#fff', path: 'M6 5h4v14H6V5zm8 0h4l-4 7 4 7h-4l-4-7 4-7z' },
  openphone: { bg: '#111827', fg: '#fff', path: 'M8 4h8v16H8V4zm2 2v12h4V6h-4z' },
  crono: { bg: '#1D4ED8', fg: '#fff', path: 'M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-6-6V4zm-1 4h2v5h4v2h-6V8z' },
  microsoft_teams: { bg: '#6264A7', fg: '#fff', path: 'M4 7h9v10H4V7zm11 1h5v8h-5V8z' },
  microsoft_teams_meetings: { bg: '#6264A7', fg: '#fff', path: 'M4 7h9v10H4V7zm11 1h5v8h-5V8z' },
  outlook_mail: { bg: '#0A66C2', fg: '#fff', path: 'M3 6h11v12H3V6zm13 2h5v8h-5V8z' },
  outlook_calendar: { bg: '#0A66C2', fg: '#fff', path: 'M5 5h14v14H5V5zm2 3v2h10V8H7z' },
  seismic: { bg: '#0F172A', fg: '#38BDF8', path: 'M5 16l4-9h3l4 9h-3l-.7-1.8H9.7L9 16H5zm5.2-4h2.6L12 8.8 10.2 12z' },
  highspot: { bg: '#0369A1', fg: '#fff', path: 'M6 17V7h3v4h6V7h3v10h-3v-4H9v4H6z' },
  sharepoint: { bg: '#038387', fg: '#fff', path: 'M6 6h8v3H9v2h4v3H9v4H6V6zm9 2h3v10h-3V8z' },
  workday_learning: { bg: '#0875E1', fg: '#fff', path: 'M5 7h14v3H5V7zm0 5h10v3H5v-3zm0 5h14v2H5v-2z' },
  mindtickle: { bg: '#7C3AED', fg: '#fff', path: 'M12 4a4 4 0 0 1 4 4v1h2v9H6V9h2V8a4 4 0 0 1 4-4zm0 2a2 2 0 0 0-2 2v1h4V8a2 2 0 0 0-2-2z' },
  workramp: { bg: '#0F766E', fg: '#fff', path: 'M4 16l5-9h3l2 4 2-4h4l-5 9h-3l-2-4-2 4H4z' },
  lessonly: { bg: '#2563EB', fg: '#fff', path: 'M6 5h12v3H9v3h8v3H9v5H6V5z' },
  scorm_export: { bg: '#334155', fg: '#fff', path: 'M6 6h12v12H6V6zm2 2v8h8V8H8z' },
  custom_webhooks: { bg: '#334155', fg: '#fff', path: 'M8 8h8v2H8V8zm0 6h8v2H8v-2zM5 11h3v2H5v-2zm11 0h3v2h-3v-2z' },
  data_export_api: { bg: '#0F766E', fg: '#fff', path: 'M7 7h10v3H7V7zm0 5h10v5H7v-5z' },
  salesnest_mcp: { bg: '#0F766E', fg: '#fff', path: 'M7 7h10v3H7V7zm0 5h10v5H7v-5z' },
}

export function BrandIcon({ provider, name }: { provider: string; name: string }) {
  const Icon = ICONS[provider]
  if (Icon) {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden title={name}>
        <Icon size={20} />
      </span>
    )
  }
  const mark = MARK[provider]
  if (mark) {
    return (
      <span
        className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-[5px]"
        style={{ background: mark.bg }}
        aria-hidden
        title={name}
      >
        <svg viewBox="0 0 24 24" className="size-4" fill={mark.fg}>
          <path d={mark.path} />
        </svg>
      </span>
    )
  }
  return (
    <span
      className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-[color:var(--s3)] text-[color:var(--t2)]"
      aria-hidden
      title={name}
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M8 8h8v8H8z" />
        <path d="M12 4v4M12 16v4M4 12h4M16 12h4" />
      </svg>
    </span>
  )
}
