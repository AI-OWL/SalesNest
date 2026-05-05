'use client'

import type { IconType } from 'react-icons'
import {
  SiAirtable,
  SiAsana,
  SiCalendly,
  SiFigma,
  SiGoogle,
  SiHubspot,
  SiIntercom,
  SiJira,
  SiMiro,
  SiNotion,
  SiSalesforce,
  SiSlack,
  SiStripe,
  SiZapier,
  SiZendesk,
  SiZoom,
} from 'react-icons/si'

const PARTNERS = [
  { name: 'Salesforce', icon: SiSalesforce },
  { name: 'HubSpot', icon: SiHubspot },
  { name: 'Slack', icon: SiSlack },
  { name: 'Google', icon: SiGoogle },
  { name: 'Notion', icon: SiNotion },
  { name: 'Asana', icon: SiAsana },
  { name: 'Intercom', icon: SiIntercom },
  { name: 'Zendesk', icon: SiZendesk },
  { name: 'Stripe', icon: SiStripe },
  { name: 'Zoom', icon: SiZoom },
  { name: 'Zapier', icon: SiZapier },
  { name: 'Airtable', icon: SiAirtable },
  { name: 'Jira', icon: SiJira },
  { name: 'Figma', icon: SiFigma },
  { name: 'Miro', icon: SiMiro },
  { name: 'Calendly', icon: SiCalendly },
] satisfies { name: string; icon: IconType }[]

export function StatsTicker() {
  const logos = [...PARTNERS, ...PARTNERS]

  return (
    <section
      className="relative overflow-hidden border-y border-white/[0.06] bg-[radial-gradient(900px_160px_at_50%_-30%,rgba(79,142,247,0.20),transparent_70%),linear-gradient(180deg,rgba(16,16,18,0.72),rgba(16,16,18,0.2))]"
      aria-label="Trusted partners"
    >
      <style>{`
        @keyframes salesnestPartnersMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .salesnest-partners-marquee {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>
      <div className="relative mx-auto flex min-h-[88px] max-w-[144rem] items-center px-5 sm:px-8">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-28 bg-gradient-to-r from-[#111113] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-28 bg-gradient-to-l from-[#111113] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />

        <div className="relative grid w-full grid-cols-1 items-center gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
          <div className="z-20 hidden md:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#5D5D68]">Trusted partners</p>
            <p className="mt-1 text-sm font-medium text-[#D8D8E0]">Works with your revenue stack</p>
          </div>

          <div className="relative min-w-0 overflow-hidden">
            <div
              className="salesnest-partners-marquee flex w-max items-center gap-11 py-4"
              style={{ animation: 'salesnestPartnersMarquee 34s linear infinite' }}
            >
              {logos.map(({ name, icon: Icon }, index) => (
                <div
                  key={`${name}-${index}`}
                  className="flex items-center gap-2.5 text-xl font-bold tracking-[-0.04em] text-[#F2F2F7] opacity-82 transition-opacity hover:opacity-100 sm:text-2xl"
                >
                  <Icon className="size-5 shrink-0 sm:size-6" aria-hidden />
                  {name}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
