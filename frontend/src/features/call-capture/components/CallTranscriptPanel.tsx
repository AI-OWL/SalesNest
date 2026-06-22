'use client'

import { useMemo } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { isRepSpeaker, resolveCallCoachingReportView } from '@/features/call-capture/callCoachingAnalysis'
import {
  buildTranscriptAnnotations,
  filterTranscriptAnnotationsForRep,
  type TranscriptAnnotation,
} from '@/features/call-capture/postCallReviewData'
import { formatMs, REPORT_CAPTION, REPORT_MUTED } from '@/features/call-capture/components/callCoachingReportShared'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'

export type CallTranscriptVariant = 'rep' | 'admin'

function annotationStyles(type: TranscriptAnnotation['type']) {
  if (type === 'win') {
    return {
      row: 'border-l-[color:var(--g)] bg-[color:var(--gt)]',
      icon: Check,
      iconClass: 'text-[color:var(--g)]',
      label: 'Win',
    }
  }
  if (type === 'coach') {
    return {
      row: 'border-l-[color:var(--pu)] bg-[color:var(--put)]',
      icon: Pencil,
      iconClass: 'text-[color:var(--pu)]',
      label: 'Coaching note',
    }
  }
  return {
    row: 'border-l-[color:var(--r)] bg-[color:var(--rt)]',
    icon: X,
    iconClass: 'text-[color:var(--r)]',
    label: 'Miss',
  }
}

function TranscriptLegend({ variant }: { variant: CallTranscriptVariant }) {
  return (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--gb)] bg-[color:var(--gt)] px-2 py-1 text-[10px] font-medium text-[color:var(--g)]">
        <Check className="size-3" aria-hidden />
        Something you did well
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))] bg-[color:var(--rt)] px-2 py-1 text-[10px] font-medium text-[color:var(--r)]">
        <X className="size-3" aria-hidden />
        Missed opportunity
      </span>
      {variant === 'admin' ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[color:color-mix(in_oklab,var(--pu)_28%,var(--line2))] bg-[color:var(--put)] px-2 py-1 text-[10px] font-medium text-[color:var(--pu)]">
          <Pencil className="size-3" aria-hidden />
          Manager coaching note
        </span>
      ) : null}
    </div>
  )
}

function TranscriptAnnotationRow({ annotation }: { annotation: TranscriptAnnotation }) {
  const styles = annotationStyles(annotation.type)
  const Icon = styles.icon

  return (
    <div
      className={cn(
        'ml-3 mr-1 rounded-r-md rounded-l-none border-l-[3px] px-3 py-2.5',
        styles.row,
      )}
    >
      <div className="flex items-start gap-2">
        <Icon className={cn('mt-0.5 size-3.5 shrink-0', styles.iconClass)} aria-hidden />
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">{styles.label}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t1)]">{annotation.note}</p>
        </div>
      </div>
    </div>
  )
}

export type CallTranscriptPanelProps = {
  session: UnifiedSession
  variant: CallTranscriptVariant
  repLabel?: string
  clientLabel?: string
  className?: string
  showLegend?: boolean
  embedded?: boolean
}

export function CallTranscriptPanel({
  session,
  variant,
  repLabel = 'You',
  clientLabel,
  className,
  showLegend = true,
  embedded = false,
}: CallTranscriptPanelProps) {
  const view = resolveCallCoachingReportView(session)
  const lines = session.corrected_transcript ?? []
  const speakerCtx = view
    ? { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }
    : { repName: session.sales_rep_name, repSpeakerLabels: [] as string[] }

  const annotations = useMemo(() => {
    if (!view) return new Map<number, TranscriptAnnotation[]>()
    return buildTranscriptAnnotations(session, view, {
      includeCoachNotes: variant === 'admin',
    })
  }, [session, view, variant])

  const resolvedClientLabel = clientLabel ?? session.client_name?.trim() ?? 'Client'

  const body = (
    <>
      {showLegend ? (
        <div className={cn(embedded ? 'border-b border-[color:var(--line2)] px-5 py-4 sm:px-6' : 'mb-5')}>
          <TranscriptLegend variant={variant} />
          {variant === 'rep' && !embedded ? (
            <p className={cn('mt-3 text-[12px]', REPORT_MUTED)}>
              Scroll the conversation — green marks wins, red marks moments to revisit. Tap timestamps to orient in the call.
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          'sn-v3-scrollbar space-y-4 overflow-y-auto',
          embedded ? 'max-h-[36rem] px-5 py-5 sm:px-6' : 'max-h-[36rem] pr-1',
        )}
      >
        {lines.length ? (
          lines.map((line, i) => {
            const isRep = isRepSpeaker(line.speaker, speakerCtx)
            const rawAnnotations = line.start_ms != null ? annotations.get(line.start_ms) ?? [] : []
            const lineAnnotations =
              variant === 'rep' ? filterTranscriptAnnotationsForRep(rawAnnotations) : rawAnnotations
            const speakerName = isRep ? repLabel : line.speaker || resolvedClientLabel

            return (
              <div key={`${line.start_ms}-${i}`} className="space-y-1">
                <div
                  className={cn(
                    'max-w-[min(100%,44rem)] rounded-2xl px-4 py-3.5',
                    isRep
                      ? 'border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))]'
                      : 'border border-[color:var(--line2)] bg-[color:var(--s1)]',
                  )}
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span
                      className={cn(
                        'text-[10px] font-semibold uppercase tracking-wide',
                        isRep ? 'text-[color:var(--blue)]' : REPORT_CAPTION,
                      )}
                    >
                      {speakerName}
                    </span>
                    {line.start_ms != null ? (
                      <span className="font-mono text-[10px] font-medium tabular-nums text-[color:var(--t2)]">
                        {formatMs(line.start_ms)}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[14px] leading-relaxed text-[color:var(--t1)]">{line.text}</p>
                </div>

                {lineAnnotations.length ? (
                  <div className="space-y-1.5 pt-0.5">
                    {lineAnnotations.map((ann, j) => (
                      <TranscriptAnnotationRow key={`${ann.type}-${j}`} annotation={ann} />
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })
        ) : (
          <p className={cn('py-12 text-center text-[13px]', REPORT_MUTED)}>
            No transcript available for this call yet.
          </p>
        )}
      </div>
    </>
  )

  if (embedded) {
    return (
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden', className)}>
        {body}
      </section>
    )
  }

  return <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6', className)}>{body}</section>
}
