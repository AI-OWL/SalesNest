'use client'

import { X } from 'lucide-react'
import type { ModelStudio } from '@/lib/course/modelStudio'
import { Color360Viewer } from '@/components/course-player/Color360Viewer'
import { Product3DCanvas } from '@/components/course-player/Product3DCanvas'
import type { VisualExplorer } from '@/types/course-blueprint'

export function VehicleViewerDialog({
  open,
  onClose,
  studio,
  trimId,
  glbUrl,
  explorer,
}: {
  open: boolean
  onClose: () => void
  studio: ModelStudio
  trimId: string | null
  glbUrl?: string | null
  explorer?: VisualExplorer | null
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={`${studio.vehicleLabel} 360 view`}>
      <button type="button" className="absolute inset-0" aria-label="Close vehicle view" onClick={onClose} />
      <div className="relative z-10 w-full max-w-5xl rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 shadow-lg">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">Vehicle view</p>
            <h2 className="text-sn-lg font-bold text-[color:var(--t1)]">{studio.vehicleLabel}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-md text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        {glbUrl ? (
          <Product3DCanvas glbUrl={glbUrl} explorer={explorer} vehicleLabel={studio.vehicleLabel} />
        ) : (
          <Color360Viewer studio={studio} trimId={trimId} />
        )}
      </div>
    </div>
  )
}
