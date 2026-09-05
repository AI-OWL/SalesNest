'use client'

import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Database, FileText, Link2, Loader2, Trash2, TrendingUp, X } from 'lucide-react'
import type { CompanyDnaWire } from '@/types/companyDna'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import {
  filterInventoryByKind,
  type DnaInventoryItem,
  type DnaSourceInventory,
} from '@/lib/profileStrength/buildDnaSourceInventory'
import { buildProfileStrengthGaps } from '@/lib/profileStrength/buildProfileStrengthGaps'
import { cn } from '@/lib/utils'

export type DnaMetricDrawerKind = 'profile-strength' | 'sources' | 'urls' | 'documents'

const DRAWER_META: Record<
  DnaMetricDrawerKind,
  { title: string; subtitle: string; icon: typeof TrendingUp }
> = {
  'profile-strength': {
    title: 'Profile strength',
    subtitle: 'How complete your company profile is for training.',
    icon: TrendingUp,
  },
  sources: {
    title: 'Sources saved',
    subtitle: 'Everything gathered during onboarding and your DNA library.',
    icon: Database,
  },
  urls: {
    title: 'Web & URLs',
    subtitle: 'Websites scraped and links saved to your profile.',
    icon: Link2,
  },
  documents: {
    title: 'Documents',
    subtitle: 'Files uploaded during onboarding or added later.',
    icon: FileText,
  },
}

function truncate(text: string, max = 280): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  return `${t.slice(0, max).trimEnd()}…`
}

function canRemoveInventoryItem(item: DnaInventoryItem): boolean {
  if (item.origin !== 'dna_library') return false
  if (item.kind === 'crm') return false
  // Synthetic fallback ids from the inventory builder are not deletable.
  if (item.id.startsWith('dna-url-') || item.id.startsWith('dna-doc-') || item.id.startsWith('dna-crm-')) {
    return false
  }
  if (item.id.startsWith('onboarding-')) return false
  return Boolean(item.id.trim())
}

function InventoryRow({
  item,
  onRemove,
  removing,
}: {
  item: DnaInventoryItem
  onRemove?: (sourceId: string) => void
  removing?: boolean
}) {
  const href = item.url
    ? item.url.startsWith('http')
      ? item.url
      : `https://${item.url}`
    : null
  const showRemove = Boolean(onRemove && canRemoveInventoryItem(item))

  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-[color:var(--t1)]">{item.title}</p>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
            {item.pipeline}
          </span>
          {showRemove ? (
            <button
              type="button"
              disabled={removing}
              onClick={() => onRemove?.(item.id)}
              className="flex size-7 items-center justify-center rounded-md text-[color:var(--t3)] transition hover:bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))] hover:text-[color:var(--r)] disabled:opacity-40"
              aria-label={`Remove ${item.title}`}
              title="Remove source"
            >
              {removing ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-3.5" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      </div>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 block truncate text-[12px] font-medium text-[color:var(--blue)] hover:underline"
        >
          {item.url}
        </a>
      ) : null}
      {item.excerpt ? (
        <p className={cn('mt-2 text-[12px] leading-relaxed', DNA_CARD_MUTED)}>
          {truncate(item.excerpt, 320)}
        </p>
      ) : null}
      <p className={cn('mt-2 text-[11px]', DNA_CARD_MUTED)}>
        {item.origin === 'onboarding' ? 'Collected during onboarding' : 'Saved in DNA library'}
        {typeof item.charCount === 'number' ? ` · ${item.charCount.toLocaleString()} characters` : ''}
      </p>
    </div>
  )
}

function DrawerEmpty({ message, actionLabel, onAction }: {
  message: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-10 text-center">
      <p className={cn('text-[13px] leading-relaxed', DNA_CARD_MUTED)}>{message}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white hover:opacity-90"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}

export type DnaMetricDetailDrawerProps = {
  kind: DnaMetricDrawerKind
  dna: CompanyDnaWire
  inventory: DnaSourceInventory
  onClose: () => void
  onAddSource?: () => void
  onStartGuided?: () => void
  onRemoveSource?: (sourceId: string) => void
  removingSourceId?: string | null
}

export function DnaMetricDetailDrawer({
  kind,
  dna,
  inventory,
  onClose,
  onAddSource,
  onStartGuided,
  onRemoveSource,
  removingSourceId,
}: DnaMetricDetailDrawerProps) {
  const [mounted, setMounted] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const meta = DRAWER_META[kind]
  const Icon = meta.icon
  const gaps = buildProfileStrengthGaps(dna)

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleClose = useCallback(() => {
    setIsClosing(true)
    window.setTimeout(onClose, 280)
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleClose])

  const urlItems = filterInventoryByKind(inventory, 'url')
  const docItems = filterInventoryByKind(inventory, 'document')

  let body: ReactNode = null

  if (kind === 'profile-strength') {
    body = (
      <div className="space-y-4">
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className={DNA_CARD_MUTED}>Overall</span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{gaps.overall}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${gaps.overall}%` }} />
          </div>
          {gaps.remaining > 0 ? (
            <p className={cn('mt-2 text-[12px]', DNA_CARD_MUTED)}>{gaps.remaining}% left to reach 100%.</p>
          ) : (
            <p className={cn('mt-2 text-[12px]', DNA_CARD_MUTED)}>Your profile is complete.</p>
          )}
        </div>

        {gaps.gaps.length > 0 ? (
          <ul className="space-y-2">
            {gaps.gaps.map((g) => (
              <li
                key={g.dimension}
                className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">{g.label}</p>
                  <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t2)]">{g.score}%</span>
                </div>
                {g.missing[0] ? (
                  <p className={cn('mt-1 text-[12px] leading-snug', DNA_CARD_MUTED)}>{g.missing[0]}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {gaps.remaining > 0 && onStartGuided ? (
          <button
            type="button"
            onClick={() => {
              handleClose()
              window.setTimeout(onStartGuided, 300)
            }}
            className="w-full rounded-lg bg-[color:var(--blue)] py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
          >
            Answer questions to improve
          </button>
        ) : null}
      </div>
    )
  } else if (kind === 'sources') {
    body =
      inventory.items.length === 0 ? (
        <DrawerEmpty
          message="No sources yet. Add your website or upload a file — we also collect these during onboarding."
          actionLabel="Add source"
          onAction={onAddSource ? () => { handleClose(); window.setTimeout(onAddSource, 300) } : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {inventory.items.map((item) => (
            <li key={item.id}>
              <InventoryRow
                item={item}
                onRemove={onRemoveSource}
                removing={Boolean(removingSourceId && removingSourceId === item.id)}
              />
            </li>
          ))}
        </ul>
      )
  } else if (kind === 'urls') {
    body =
      urlItems.length === 0 ? (
        <DrawerEmpty
          message="No websites saved yet. Your company URL from onboarding will appear here after analysis."
          actionLabel="Add website"
          onAction={onAddSource ? () => { handleClose(); window.setTimeout(onAddSource, 300) } : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {urlItems.map((item) => (
            <li key={item.id}>
              <InventoryRow
                item={item}
                onRemove={onRemoveSource}
                removing={Boolean(removingSourceId && removingSourceId === item.id)}
              />
            </li>
          ))}
        </ul>
      )
  } else {
    body =
      docItems.length === 0 ? (
        <DrawerEmpty
          message="No documents yet. Upload a deck or PDF during onboarding or from this page."
          actionLabel="Upload file"
          onAction={onAddSource ? () => { handleClose(); window.setTimeout(onAddSource, 300) } : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {docItems.map((item) => (
            <li key={item.id}>
              <InventoryRow
                item={item}
                onRemove={onRemoveSource}
                removing={Boolean(removingSourceId && removingSourceId === item.id)}
              />
            </li>
          ))}
        </ul>
      )
  }

  if (!mounted) return null

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[500] flex justify-end bg-black/40 backdrop-blur-md transition-opacity duration-300',
        mounted && !isClosing ? 'opacity-100' : 'opacity-0',
      )}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dna-metric-drawer-title"
        className={cn(
          'flex h-[100dvh] w-full max-w-[min(100vw-1rem,34rem)] flex-col bg-[color:var(--s1)] shadow-2xl transition-transform duration-300 sm:border-l sm:border-[color:var(--line)]',
          mounted && !isClosing ? 'translate-x-0' : 'translate-x-full',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-[color:var(--line2)] px-5 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s3)]">
                <Icon className="size-5 text-[color:var(--t1)]" aria-hidden />
              </span>
              <div>
                <h2 id="dna-metric-drawer-title" className="text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
                  {meta.title}
                </h2>
                <p className={cn('mt-0.5 text-[12px] leading-snug', DNA_CARD_MUTED)}>{meta.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              aria-label="Close panel"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">{body}</div>
      </div>
    </div>,
    document.body,
  )
}
