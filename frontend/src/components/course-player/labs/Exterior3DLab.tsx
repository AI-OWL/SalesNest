'use client'

import { useState } from 'react'
import { Color360Viewer } from '@/components/course-player/Color360Viewer'
import { VehicleViewerDialog } from '@/components/course-player/VehicleViewerDialog'
import { resolveModelStudio } from '@/lib/course/modelStudio'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function Exterior3DLab({ blueprint, selectedTrimId }: LabProps) {
  const studio = resolveModelStudio(blueprint)
  const [open, setOpen] = useState(false)
  const explorer =
    blueprint.modules.flatMap((mod) => mod.lessons).find((lesson) => lesson.visualExplorer)?.visualExplorer || null
  const trimId = selectedTrimId
  return (
    <div className="space-y-3">
      <Color360Viewer studio={studio} trimId={trimId} onOpen={() => setOpen(true)} />
      <VehicleViewerDialog
        open={open}
        onClose={() => setOpen(false)}
        studio={studio}
        trimId={trimId || null}
        explorer={explorer}
      />
    </div>
  )
}
