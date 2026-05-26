'use client'

import * as React from 'react'
import Link from 'next/link'
import { ChevronRight, Loader2, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export type IntegrationsSectionItemStatus =
  | 'connected'
  | 'connected_warning'
  | 'disconnected'
  | 'coming_soon'

export type IntegrationsSectionItem = {
  id: string
  title: string
  description: string
  initials: string
  logo: { color: string; bg: string; border: string }
  status: IntegrationsSectionItemStatus
  /** One line under description, e.g. last sync + leads */
  meta?: string
  mappingCta?: { label: string; onClick: () => void }
  /** Main CRM action: Connect, Sync, Submit key, etc. */
  primaryAction?: {
    label: string
    onClick: () => void
    disabled?: boolean
    loading?: boolean
    variant?: 'default' | 'secondary' | 'outline' | 'destructive'
  }
  /** Connected-only helpers */
  onMapFields?: () => void
  onManage?: () => void
  learnMoreHref?: string
  /** Optional block under description (e.g. API key field) */
  extra?: React.ReactNode
}

export type IntegrationsSectionProps = {
  heading?: string
  subheading?: string
  items: IntegrationsSectionItem[]
  /** e.g. Follow Up Boss API key panel */
  belowGrid?: React.ReactNode
  /** “Don’t see your CRM?” */
  onRequestIntegration?: () => void
  className?: string
  containerClassName?: string
}

function statusLabel(status: IntegrationsSectionItemStatus): string {
  switch (status) {
    case 'connected':
      return 'Connected'
    case 'connected_warning':
      return 'Needs attention'
    case 'coming_soon':
      return 'Coming soon'
    default:
      return 'Disconnected'
  }
}

function StatusBadge({ status }: { status: IntegrationsSectionItemStatus }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        status === 'connected' &&
          'border-[color:color-mix(in_oklab\,var(--blue)_35%\,var(--line2))] bg-[color:var(--bt)] text-[color:var(--blue)]',
        status === 'connected_warning' &&
          'border-[color:color-mix(in_oklab\,var(--a)_35%\,var(--line2))] bg-[color:var(--at)] text-[color:var(--a)]',
        status === 'disconnected' && 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
        status === 'coming_soon' && 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
      )}
    >
      {statusLabel(status)}
    </span>
  )
}

function IntegrationTile({ item }: { item: IntegrationsSectionItem }) {
  const learnHref = item.learnMoreHref ?? '/help'
  const showTools = item.status === 'connected' || item.status === 'connected_warning'

  return (
    <Card
      className={cn(
        'border border-[color:var(--line2)] bg-[color:var(--s2)] py-0 text-[color:var(--t1)] shadow-sm ring-0',
        item.status === 'connected_warning' && 'ring-1 ring-[color:color-mix(in_oklab\,var(--a)_28%\,var(--line2))]',
      )}
    >
      <CardContent className="space-y-4 px-5 pb-1 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div
            className="flex size-11 shrink-0 items-center justify-center rounded-full border text-xs font-bold tracking-tight"
            style={{
              background: item.logo.bg,
              color: item.logo.color,
              borderColor: item.logo.border,
            }}
          >
            {item.initials}
          </div>
          <StatusBadge status={item.status} />
        </div>
        <div className="space-y-2">
          <h3 className="text-base font-semibold tracking-tight">{item.title}</h3>
          <p className="line-clamp-3 text-sm leading-relaxed text-[color:var(--t2)]">{item.description}</p>
          {item.meta ? <p className="text-xs leading-relaxed text-[color:var(--t2)]">{item.meta}</p> : null}
          {item.mappingCta ? (
            <button
              type="button"
              onClick={item.mappingCta.onClick}
              className="text-left text-xs font-semibold text-[color:var(--a)] underline-offset-2 hover:underline"
            >
              {item.mappingCta.label}
            </button>
          ) : null}
          {item.extra ? <div className="pt-1">{item.extra}</div> : null}
        </div>
      </CardContent>
      <CardFooter className="flex flex-col items-stretch gap-2 border-t border-dashed border-[color:var(--line2)] bg-transparent px-5 py-4">
        <div className="flex flex-wrap gap-2">
          {item.primaryAction ? (
            <Button
              type="button"
              variant={item.primaryAction.variant ?? 'default'}
              size="sm"
              className={cn(
                'gap-1.5 rounded-xl shadow-none',
                (item.primaryAction.variant ?? 'default') === 'default' &&
                  'border-0 bg-[color:var(--blue)] text-white hover:opacity-95',
              )}
              disabled={item.primaryAction.disabled || item.primaryAction.loading}
              onClick={item.primaryAction.onClick}
            >
              {item.primaryAction.loading ? (
                <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
              ) : null}
              {item.primaryAction.label}
            </Button>
          ) : null}
          {showTools && item.onMapFields ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)]"
              onClick={item.onMapFields}
            >
              Map fields
            </Button>
          ) : null}
          {showTools && item.onManage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="size-9 shrink-0 rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)]"
              onClick={item.onManage}
              aria-label="CRM settings"
            >
              <Settings className="size-4" />
            </Button>
          ) : null}
        </div>
        <Button
          asChild
          variant="secondary"
          size="sm"
          className="w-fit gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] pr-2 text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s4)]"
        >
          <Link href={learnHref}>
            Learn more
            <ChevronRight className="ml-0 size-3.5 opacity-50" aria-hidden />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

/**
 * Integrations marketing grid — shadcn Card + Button, SalesNest dark tokens.
 * Wire CRM actions from the parent (`/settings/integrations` page).
 */
export function IntegrationsSection({
  heading = 'Integrate with your CRM',
  subheading = 'Connect your pipeline so coaching uses real stages, contacts, and lost-deal context — not generic scripts.',
  items,
  belowGrid,
  onRequestIntegration,
  className,
  containerClassName,
}: IntegrationsSectionProps) {
  return (
    <section className={cn('pb-16 pt-6 sm:pb-20 sm:pt-8', className)}>
      <div className={cn('mx-auto max-w-5xl px-4 sm:px-6', containerClassName)}>
        {heading ? (
          <div className="mb-10 text-center">
            <h1 className="text-balance font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-3xl md:text-4xl">
              {heading}
            </h1>
            {subheading ? (
              <p className="mx-auto mt-4 max-w-2xl text-pretty text-sm leading-relaxed text-[color:var(--t2)] sm:text-base">
                {subheading}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {items.map((item) => (
            <IntegrationTile key={item.id} item={item} />
          ))}
        </div>

        {belowGrid ? <div className="mt-8">{belowGrid}</div> : null}

        {onRequestIntegration ? (
          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={onRequestIntegration}
              className="text-sm font-medium text-[color:var(--blue)] underline-offset-2 hover:text-[color:var(--blue-h)] hover:underline"
            >
              Don&apos;t see your CRM? Request an integration →
            </button>
          </div>
        ) : null}
      </div>
    </section>
  )
}

export default IntegrationsSection
