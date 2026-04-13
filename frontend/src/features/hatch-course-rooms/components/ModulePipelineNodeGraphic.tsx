'use client';

import { IsometricBuilding } from './pipelineBuildings';
import { KiaK5ModuleIcon } from './KiaK5ModuleIcon';

/** What to draw at each module stop on the course path. Switch here to flip the whole product. */
export type PipelineModuleVisual = 'car' | 'building';

/** Default: K5-style cars. Set to `building` to restore isometric towers. */
export const PIPELINE_MODULE_VISUAL: PipelineModuleVisual = 'car';

export type ModulePipelineNodeGraphicProps = {
  variant: 'completed' | 'active' | 'locked';
  size?: number;
  index?: number;
  /** Override global default for experiments or A/B. */
  visual?: PipelineModuleVisual;
};

export function ModulePipelineNodeGraphic({
  variant,
  size = 100,
  index = 0,
  visual = PIPELINE_MODULE_VISUAL,
}: ModulePipelineNodeGraphicProps) {
  if (visual === 'building') {
    return <IsometricBuilding variant={variant} size={size} index={index} />;
  }
  return <KiaK5ModuleIcon variant={variant} size={size} index={index} />;
}
