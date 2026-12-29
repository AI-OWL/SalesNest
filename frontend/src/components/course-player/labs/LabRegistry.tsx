'use client'

import type { ReactNode } from 'react'
import type { LabId } from '@/lib/course-schema'
import type { LabProps } from '@/components/course-player/labs/labTypes'
import { CompetitorMatrixLab } from '@/components/course-player/labs/CompetitorMatrixLab'
import { EmiCalculatorLab } from '@/components/course-player/labs/EmiCalculatorLab'
import { Exterior3DLab } from '@/components/course-player/labs/Exterior3DLab'
import { InfotainmentToggleLab } from '@/components/course-player/labs/InfotainmentToggleLab'
import { InteriorGalleryLab } from '@/components/course-player/labs/InteriorGalleryLab'
import { ObjectionAccordionLab } from '@/components/course-player/labs/ObjectionAccordionLab'
import { PowertrainMpgLab } from '@/components/course-player/labs/PowertrainMpgLab'
import { SafetyExplorerLab } from '@/components/course-player/labs/SafetyExplorerLab'
import { TrimMatrixLab } from '@/components/course-player/labs/TrimMatrixLab'
import { YoyCompareLab } from '@/components/course-player/labs/YoyCompareLab'

const LABS: Record<LabId, (props: LabProps) => ReactNode> = {
  yoy_compare: YoyCompareLab,
  exterior_3d_viewer: Exterior3DLab,
  powertrain_mpg: PowertrainMpgLab,
  interior_gallery: InteriorGalleryLab,
  infotainment_toggle: InfotainmentToggleLab,
  safety_explorer: SafetyExplorerLab,
  trim_matrix: TrimMatrixLab,
  competitor_matrix: CompetitorMatrixLab,
  objection_accordion: ObjectionAccordionLab,
  emi_calculator: EmiCalculatorLab,
}

export function CourseLab({ labId, ...props }: LabProps & { labId: LabId }) {
  const Lab = LABS[labId]
  return <Lab {...props} />
}
