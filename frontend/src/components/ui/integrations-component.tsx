'use client'

import * as React from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Circle,
  Database,
  Loader2,
  MinusCircle,
  Plug,
  Settings,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type IntegrationsSectionItemStatus =
  | 'connected'
  | 'connected_warning'
  | 'disconnected'
  | 'coming_soon'

export type IntegrationsSectionFeature = {
  label: string
  unlocked: boolean
  needsConfig?: boolean
}

export type IntegrationsSectionItem = {
  id: string
  title: string
  description: string
  initials: string
  logo: { color: string; bg: string; border: string }
  status: IntegrationsSectionItemStatus
  meta?: string
  features?: IntegrationsSectionFeature[]
  accentColor?: string
  icon?: LucideIcon
  primaryAction?: {
    label: string
    onClick: () => void
    disabled?: boolean
    loading?: boolean
    variant?: 'default' | 'secondary' | 'outline' | 'destructive'
  }
  secondaryAction?: {
    label: string
    onClick: () => void
    disabled?: boolean
    loading?: boolean
    variant?: 'default' | 'secondary' | 'outline' | 'destructive'
  }
  onManage?: () => void
  /** Opens CRM-specific connection guide (replaces generic help link). */
  onLearnMore?: () => void
  extra?: React.ReactNode
  /** Overrides default disconnected placeholder copy in the tile body. */
  emptyHint?: string
}

export type IntegrationsSectionProps = {
  heading?: string
  subheading?: string
  items: IntegrationsSectionItem[]
  belowGrid?: React.ReactNode
  onRequestIntegration?: () => void
  className?: string
  /** Grid section label (default: CRM connectors). Pass empty string to hide. */
  gridLabel?: string
  gridClassName?: string
  compact?: boolean
  /** Tighter cards for dense multi-column grids (onboarding). */
  compactTiles?: boolean
  /** Tabbed integrations page — heading/subheading live in PageHeader only. */
  embedded?: boolean
}

const CRM_ACCENT: Record<string, string> = {
  hubspot: 'bg-[color:color-mix(in_oklab,#e8601c_16%,var(--s3))]',
  salesforce: 'bg-[color:color-mix(in_oklab,#00a1e0_16%,var(--s3))]',
  followupboss: 'bg-[color:color-mix(in_oklab,#b42318_14%,var(--s3))]',
}

const CRM_ICON: Record<string, LucideIcon> = {
  hubspot: Plug,
  salesforce: Database,
  followupboss: Briefcase,
}

const SOON_ACCENT = 'bg-[color:color-mix(in_oklab,#a855f7_14%,var(--s3))]'

function integrationAccent(item: IntegrationsSectionItem): string {
  if (item.accentColor) return item.accentColor
  if (item.status === 'coming_soon') return SOON_ACCENT
  return CRM_ACCENT[item.id] ?? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]'
}

function integrationIcon(item: IntegrationsSectionItem): LucideIcon {
  if (item.icon) return item.icon
  if (item.status === 'coming_soon') return Circle
  return CRM_ICON[item.id] ?? Plug
}

function StatusBadge({ status }: { status: IntegrationsSectionItemStatus }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:color-mix(in_oklab,#30d158_12%,var(--s3))] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#30d158]">
        <CheckCircle2 className="size-3" aria-hidden />
        Connected
      </span>
    )
  }
  if (status === 'connected_warning') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
        <MinusCircle className="size-3" aria-hidden />
        Needs attention
      </span>
    )
  }
  if (status === 'coming_soon') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--s3)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider',
          DNA_CARD_MUTED,
        )}
      >
        <Circle className="size-3" aria-hidden />
        Coming soon
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--s3)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider',
        DNA_CARD_MUTED,
      )}
    >
      <Circle className="size-3" aria-hidden />
      Not connected
    </span>
  )
}

function IntegrationTile({ item, compact = false }: { item: IntegrationsSectionItem; compact?: boolean }) {
  const showTools = item.status === 'connected' || item.status === 'connected_warning'
  const isSoon = item.status === 'coming_soon'
  const isDisconnected = item.status === 'disconnected'
  const Icon = integrationIcon(item)
  const accent = integrationAccent(item)

  const features = item.features ?? []
  const unlockedCount = features.filter((f) => f.unlocked).length
  const progressPct =
    features.length > 0 ? Math.round((unlockedCount / features.length) * 100) : item.status === 'connected' ? 100 : 0

  const statLines = features
    .filter((f) => f.unlocked || f.needsConfig)
    .slice(0, 2)
    .map((f) => f.label)

  const featureBadges = features
    .filter((f) => f.unlocked)
    .slice(0, 2)
    .map((f) => f.label)

  const progressStatus =
    item.status === 'connected'
      ? 'complete'
      : item.status === 'connected_warning'
        ? 'partial'
        : 'empty'

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-xl border bg-[color:var(--s2)] text-left transition-all duration-200',
        'hover:-translate-y-[2px] hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.4)]',
        'border-[color:var(--line2)] hover:border-[color:var(--line)]',
        (isDisconnected || isSoon) && 'hover:border-[color:var(--blue)]',
        item.status === 'connected_warning' &&
          'ring-1 ring-[color:color-mix(in_oklab,var(--a)_18%,var(--line2))]',
      )}
    >
      <div className={cn('flex flex-1 flex-col', compact ? 'p-4' : 'p-5')}>
        <div className={cn('flex items-start justify-between gap-2', compact ? 'mb-3' : 'mb-4')}>
          <div className={cn('flex shrink-0 items-center justify-center rounded-lg', accent, compact ? 'size-9' : 'size-10')}>
            {item.initials && item.status !== 'coming_soon' ? (
              <span
                className="text-[11px] font-bold tracking-tight"
                style={{ color: item.logo.color }}
                aria-hidden
              >
                {item.initials}
              </span>
            ) : (
              <Icon className="size-5 text-[color:var(--t1)]" aria-hidden />
            )}
          </div>
          <StatusBadge status={item.status} />
        </div>

        <div className={compact ? 'mb-3' : 'mb-4'}>
          <h3 className={cn('font-semibold tracking-tight text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]', compact ? 'text-[14px]' : 'text-[15px]')}>
            {item.title}
          </h3>
          <p className={cn('mt-1 leading-snug', DNA_CARD_MUTED, compact ? 'line-clamp-2 text-[12px]' : 'line-clamp-2 text-[13px]')}>{item.description}</p>
          {item.meta && !compact ? <p className={cn('mt-2 text-[12px] leading-snug', DNA_CARD_MUTED)}>{item.meta}</p> : null}
        </div>

        {!compact ? (
        <div className="mb-5 flex-1">
          {statLines.length > 0 || featureBadges.length > 0 ? (
            <div className="flex flex-col gap-3">
              {statLines.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {statLines.map((stat) => (
                    <li key={stat} className={cn('flex items-start gap-2 text-[12px] leading-snug', DNA_CARD_MUTED)}>
                      <CheckCircle2 className={cn('mt-[2px] size-3.5 shrink-0', DNA_CARD_MUTED)} aria-hidden />
                      <span className="line-clamp-1">{stat}</span>
                    </li>
                  ))}
                </ul>
              )}
              {featureBadges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {featureBadges.map((badge) => (
                    <span
                      key={badge}
                      className={cn(
                        'inline-flex items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-0.5 text-[11px] font-medium leading-tight shadow-sm',
                        DNA_CARD_MUTED,
                      )}
                    >
                      {badge}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className={cn('text-[12px] leading-snug italic', DNA_CARD_MUTED)}>
              {isSoon
                ? 'On the roadmap.'
                : isDisconnected
                  ? item.emptyHint ?? 'Connect to pull deals into Company DNA.'
                  : 'Details saved.'}
            </p>
          )}
        </div>
        ) : null}

        {item.extra ? <div className={cn(compact ? 'mb-2' : 'mb-4')}>{item.extra}</div> : null}

        <div className={cn('mt-auto border-t border-[color:var(--line2)]', compact ? 'pt-3' : 'pt-4')}>
          {features.length > 0 && !isSoon && !compact ? (
            <div className="mb-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className={cn('text-[11px] font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Capabilities</p>
                <p className={cn('text-[12px] font-semibold tabular-nums', DNA_CARD_MUTED)}>{progressPct}%</p>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500 ease-out',
                    progressStatus === 'complete'
                      ? 'bg-[#30d158]'
                      : progressStatus === 'partial'
                        ? 'bg-amber-400'
                        : 'bg-transparent',
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {item.primaryAction ? (
              <Button
                type="button"
                variant={item.primaryAction.variant ?? 'default'}
                size="sm"
                className={cn(
                  'gap-1.5 rounded-lg shadow-none',
                  (item.primaryAction.variant ?? 'default') === 'default' &&
                    'border-0 bg-[color:var(--blue)] text-white hover:opacity-95',
                )}
                disabled={item.primaryAction.disabled || item.primaryAction.loading || isSoon}
                onClick={item.primaryAction.onClick}
              >
                {item.primaryAction.loading ? (
                  <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                ) : null}
                {item.primaryAction.label}
              </Button>
            ) : isSoon ? (
              <Button type="button" size="sm" variant="secondary" disabled className="rounded-lg shadow-none">
                Coming soon
              </Button>
            ) : null}
            {showTools && item.secondaryAction ? (
              <Button
                type="button"
                variant={item.secondaryAction.variant ?? 'outline'}
                size="sm"
                className="gap-1.5 rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none hover:bg-[color:var(--s3)]"
                disabled={item.secondaryAction.disabled || item.secondaryAction.loading}
                onClick={item.secondaryAction.onClick}
              >
                {item.secondaryAction.loading ? (
                  <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                ) : null}
                {item.secondaryAction.label}
              </Button>
            ) : null}
            {showTools && item.onManage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none hover:bg-[color:var(--s3)]"
                onClick={item.onManage}
              >
                <Settings className="size-4" aria-hidden />
                Settings
              </Button>
            ) : null}
            {item.onLearnMore ? (
              <button
                type="button"
                onClick={item.onLearnMore}
                className="ml-auto inline-flex items-center gap-0.5 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              >
                Learn more
                <ChevronRight className="size-3.5 opacity-60" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}

function IntegrationGrid({
  label,
  items,
  id,
  className,
  compactTiles = false,
}: {
  label: string | null | undefined
  items: IntegrationsSectionItem[]
  id: string
  className?: string
  compactTiles?: boolean
}) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-[22px] px-7">
        {label ? (
          <h2 id={id} className="text-[14px] font-semibold text-[color:var(--t1)]">
            {label}
          </h2>
        ) : null}
      </div>
      <div
        className={cn(
          'grid grid-cols-1 items-stretch gap-4 px-7 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4',
          className,
        )}
        aria-labelledby={label ? id : undefined}
      >
        {items.map((item) => (
          <IntegrationTile key={item.id} item={item} compact={compactTiles} />
        ))}
      </div>
    </div>
  )
}

/**
 * Integrations grid — Company DNA step card layout (icon shell, stats, progress, footer actions).
 */
export function IntegrationsSection({
  heading,
  subheading,
  items,
  belowGrid,
  onRequestIntegration,
  className,
  gridLabel = 'CRM connectors',
  gridClassName,
  compact = false,
  compactTiles = false,
  embedded = false,
}: IntegrationsSectionProps) {
  const crmItems = items.filter((i) => i.status !== 'coming_soon')
  const soonItems = items.filter((i) => i.status === 'coming_soon')

  return (
    <section className={cn(compact ? 'pb-4' : 'pb-12', className)}>
      {!embedded && (heading || subheading) ? (
        <div className={cn('mb-8 px-7 text-center sm:text-left', compact && 'mb-5', !heading && subheading && 'mb-6')}>
          {heading ? (
            <h2 className="text-balance text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl">
              {heading}
            </h2>
          ) : null}
          {subheading ? (
            <p
              className={cn(
                'max-w-2xl text-pretty text-sm leading-relaxed text-[color:var(--t2)]',
                heading && 'mt-2',
              )}
            >
              {subheading}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className={cn('flex flex-col gap-8 sm:gap-10', compact && 'gap-5')}>
        <IntegrationGrid
          label={gridLabel}
          items={crmItems}
          id="integrations-crm-heading"
          className={gridClassName}
          compactTiles={compactTiles}
        />
        {!compact ? (
          <IntegrationGrid
            label="Coming soon"
            items={soonItems}
            id="integrations-soon-heading"
            className={gridClassName}
          />
        ) : null}
      </div>

      {belowGrid ? <div className={cn('mt-8 px-7', compact && 'mt-4')}>{belowGrid}</div> : null}

      {onRequestIntegration ? (
        <div className="mt-10 flex justify-center px-7">
          <button
            type="button"
            onClick={onRequestIntegration}
            className="text-sm font-medium text-[color:var(--blue)] underline-offset-2 hover:text-[color:var(--blue-h)] hover:underline"
          >
            Don&apos;t see your CRM? Request an integration →
          </button>
        </div>
      ) : null}
    </section>
  )
}

export default IntegrationsSection
