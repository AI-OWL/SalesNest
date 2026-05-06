/**
 * Re-export so Hatch course admin can import from this folder.
 * Implementation lives in hatch-course-rooms (shared with learner PipelineView).
 */
export {
  ModulePipelineNodeGraphic,
  PIPELINE_MODULE_VISUAL,
  type PipelineModuleVisual,
  type ModulePipelineNodeGraphicProps,
} from '@/features/hatch-course-rooms/components/ModulePipelineNodeGraphic';

export {
  FloorRoomIcon,
  PipelineModuleFloorIcon,
  type FloorRoomKey,
} from '@/features/hatch-course-rooms/components/FloorRoomIcon';
