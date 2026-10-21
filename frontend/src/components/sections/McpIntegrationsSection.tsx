'use client'

import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  SiGmail,
  SiGooglecalendar,
  SiGoogledrive,
  SiGooglemeet,
  SiHubspot,
  SiNotion,
  SiSalesforce,
  SiSlack,
  SiZoom,
} from 'react-icons/si'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { AnimatedBeam } from '@/components/ui/animated-beam'
import { cn } from '@/lib/utils'

const ALERTS = [
  '3 coaching alerts across the east floor',
  '2 reps overdue on Hatch objection drills',
  '1 discovery gap flagged before live calls',
] as const

function OutlookLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        fill="#0a66c2"
        d="M12.5 2.5h7A2.5 2.5 0 0 1 22 5v14a2.5 2.5 0 0 1-2.5 2.5h-7V2.5Z"
      />
      <path
        fill="#28a8ea"
        d="M2 6.5A2.5 2.5 0 0 1 4.5 4H12.5v16H4.5A2.5 2.5 0 0 1 2 17.5v-11Z"
      />
      <circle cx="8.25" cy="12" r="3.1" fill="#fff" />
    </svg>
  )
}

function FollowUpBossLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <rect width="24" height="24" rx="5" fill="#b42318" />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        fill="#fff"
        fontSize="9"
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        FUB
      </text>
    </svg>
  )
}

function TeamsLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        fill="#6264a7"
        d="M17.5 7.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM13 9.25h9A1.75 1.75 0 0 1 23.75 11v7.5A3.25 3.25 0 0 1 20.5 21.75h-5A3.25 3.25 0 0 1 12.25 18.5V11A1.75 1.75 0 0 1 13 9.25Z"
      />
      <path
        fill="#7b83eb"
        d="M3.5 6.5h9A2.5 2.5 0 0 1 15 9v9.5A3.5 3.5 0 0 1 11.5 22h-8A3.5 3.5 0 0 1 0 18.5V9a2.5 2.5 0 0 1 2.5-2.5H3.5Z"
      />
      <path
        fill="#fff"
        d="M8 11.1c.95 0 1.55.55 1.55 1.35 0 .7-.4 1.2-.95 1.4l1.15 1.95h-1.25l-1-1.75H7.35v1.75H6.2V11.1H8Zm0 1.95c.4 0 .65-.25.65-.55s-.25-.55-.65-.55H7.35v1.1H8Z"
      />
    </svg>
  )
}

const Circle = forwardRef<
  HTMLDivElement,
  { className?: string; children?: ReactNode; label: string }
>(({ className, children, label }, ref) => (
  <div
    ref={ref}
    title={label}
    aria-label={label}
    className={cn(
      'z-10 flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-[0_8px_22px_-12px_rgba(37,99,235,0.18)] sm:size-12',
      className,
    )}
  >
    {children}
  </div>
))
Circle.displayName = 'Circle'

function IntegrationBeam() {
  const containerRef = useRef<HTMLDivElement>(null)
  const hubRef = useRef<HTMLDivElement>(null)

  const hubspotRef = useRef<HTMLDivElement>(null)
  const salesforceRef = useRef<HTMLDivElement>(null)
  const fubRef = useRef<HTMLDivElement>(null)
  const gmailRef = useRef<HTMLDivElement>(null)
  const driveRef = useRef<HTMLDivElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)
  const slackRef = useRef<HTMLDivElement>(null)
  const outlookRef = useRef<HTMLDivElement>(null)
  const teamsRef = useRef<HTMLDivElement>(null)
  const notionRef = useRef<HTMLDivElement>(null)
  const meetRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)

  const left = [
    { ref: hubspotRef, name: 'HubSpot', logo: <SiHubspot className="size-5 text-[#ff7a59]" aria-hidden /> },
    { ref: salesforceRef, name: 'Salesforce', logo: <SiSalesforce className="size-5 text-[#00a1e0]" aria-hidden /> },
    { ref: fubRef, name: 'Follow Up Boss', logo: <FollowUpBossLogo /> },
    { ref: gmailRef, name: 'Gmail', logo: <SiGmail className="size-5 text-[#ea4335]" aria-hidden /> },
    { ref: driveRef, name: 'Google Drive', logo: <SiGoogledrive className="size-5 text-[#34a853]" aria-hidden /> },
    { ref: calendarRef, name: 'Google Calendar', logo: <SiGooglecalendar className="size-5 text-[#4285f4]" aria-hidden /> },
  ] as const

  const right = [
    { ref: slackRef, name: 'Slack', logo: <SiSlack className="size-5 text-[#e01e5a]" aria-hidden /> },
    { ref: outlookRef, name: 'Outlook', logo: <OutlookLogo /> },
    { ref: teamsRef, name: 'Microsoft Teams', logo: <TeamsLogo /> },
            { ref: notionRef, name: 'Notion', logo: <SiNotion className="size-5 text-slate-800" aria-hidden /> },
    { ref: meetRef, name: 'Google Meet', logo: <SiGooglemeet className="size-5 text-[#00897b]" aria-hidden /> },
    { ref: zoomRef, name: 'Zoom', logo: <SiZoom className="size-5 text-[#2d8cff]" aria-hidden /> },
  ] as const

  const [alertIndex, setAlertIndex] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => {
      setAlertIndex((i) => (i + 1) % ALERTS.length)
    }, 3200)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="relative flex w-full flex-col items-center gap-4">
      <div className="relative z-20 mx-auto w-full max-w-md px-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={ALERTS[alertIndex]}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.35 }}
            className="flex items-center gap-3 rounded-full border border-red-300/80 bg-white px-4 py-3 shadow-[0_0_0_4px_rgba(248,113,113,0.1),0_0_24px_rgba(239,68,68,0.18)]"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#4f8ef7]/12 text-[#4f8ef7]">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <p className="text-[0.9rem] font-semibold leading-snug text-slate-900 sm:text-[0.95rem]">
              {ALERTS[alertIndex]}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div
        ref={containerRef}
        className="relative flex h-[360px] w-full items-center justify-center overflow-hidden rounded-2xl border border-[#c9daf5] bg-[linear-gradient(165deg,#e8f0fe_0%,#f3f7fd_48%,#e6eefb_100%)] px-4 py-6 shadow-[0_18px_44px_-24px_rgba(37,99,235,0.28)] sm:h-[400px] sm:px-8"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(79,142,247,0.16) 1px, transparent 0)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden
        />
        <div className="relative z-10 flex w-full max-w-xl items-center justify-between gap-3 sm:gap-6">
          <div className="flex flex-col items-center gap-3 sm:gap-3.5">
            {left.map((node) => (
              <Circle key={node.name} ref={node.ref} label={node.name}>
                {node.logo}
              </Circle>
            ))}
          </div>

          <Circle
            ref={hubRef}
            label="SalesNest"
            className="size-16 border-[#4f8ef7]/40 bg-[#4f8ef7] text-white shadow-[0_0_32px_-8px_rgba(79,142,247,0.85)] sm:size-[4.5rem]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo-mark.png"
              alt=""
              className="size-7 object-contain brightness-0 invert sm:size-8"
            />
          </Circle>

          <div className="flex flex-col items-center gap-3 sm:gap-3.5">
            {right.map((node) => (
              <Circle key={node.name} ref={node.ref} label={node.name}>
                {node.logo}
              </Circle>
            ))}
          </div>
        </div>

        {left.map((node, index) => (
          <AnimatedBeam
            key={`l-${node.name}`}
            containerRef={containerRef}
            fromRef={node.ref}
            toRef={hubRef}
            curvature={index < 3 ? -24 - index * 10 : 24 + (index - 3) * 10}
            pathColor="#bfdbfe"
            pathWidth={1.5}
            pathOpacity={0.7}
            gradientStartColor="#60a5fa"
            gradientStopColor="#4f8ef7"
            duration={5 + index * 0.2}
            delay={index * 0.12}
          />
        ))}
        {right.map((node, index) => (
          <AnimatedBeam
            key={`r-${node.name}`}
            containerRef={containerRef}
            fromRef={node.ref}
            toRef={hubRef}
            reverse
            curvature={index < 3 ? -24 - index * 10 : 24 + (index - 3) * 10}
            pathColor="#bfdbfe"
            pathWidth={1.5}
            pathOpacity={0.7}
            gradientStartColor="#60a5fa"
            gradientStopColor="#4f8ef7"
            duration={5.1 + index * 0.2}
            delay={0.08 + index * 0.12}
          />
        ))}
      </div>
    </div>
  )
}

export function McpIntegrationsSection() {
  return (
    <section
      id="outcomes"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-[#f4f7fc]"
      aria-label="SalesNest integrations and alerts"
    >
      <div className="mx-auto grid h-full w-full max-w-6xl grid-cols-1 items-center gap-8 px-[clamp(1.25rem,4vw,2.5rem)] py-[calc(3.75rem+clamp(0.75rem,2vh,1.5rem))] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14">
        <div className="min-w-0">
          <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[#4f8ef7]">
            Integrations
          </p>
          <h2 className="mt-3 max-w-[14ch] font-[family-name:var(--font-display)] text-[clamp(1.95rem,4.2vw,3.15rem)] font-bold leading-[1.04] tracking-tight text-slate-900">
            Catch what others miss
          </h2>
          <p className="mt-4 max-w-[36ch] text-[clamp(0.98rem,1.35vw,1.1rem)] font-medium leading-relaxed text-slate-600">
            Connect the CRM, mail, calendar, and chat your floor already uses. SalesNest watches
            every seat and surfaces coaching alerts before live deals pay for the gap.
          </p>

          <ul className="mt-7 space-y-3.5">
            {[
              'Pipeline context from HubSpot, Salesforce, and Follow Up Boss',
              'Practice readiness next to Slack, Teams, and email',
              'Live alerts when a rep needs coaching before the next call',
            ].map((line) => (
              <li key={line} className="flex items-start gap-3 text-[0.95rem] leading-snug text-slate-700">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#4f8ef7]" aria-hidden />
                {line}
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <BookDemoButton className="inline-flex items-center gap-2 rounded-xl bg-[#4f8ef7] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(79,142,247,0.5)] transition-colors hover:bg-[#3d7de0]">
              Book a demo
              <ArrowRight className="size-4" aria-hidden />
            </BookDemoButton>
          </div>
        </div>

        <div className="min-w-0">
          <IntegrationBeam />
        </div>
      </div>
    </section>
  )
}
