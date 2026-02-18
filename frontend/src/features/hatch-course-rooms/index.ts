export {
  CourseRoomsOverview,
  ModuleRoom,
  BlockRenderer,
  SkillWeb,
  SKILL_WEB_VIEWBOX,
  SKILL_WEB_NODE_POSITIONS,
} from './components';
export type { Course, Module, Block } from './types';
export {
  getCompletedBlocks,
  setBlockCompleted,
  getModuleProgress,
  getCourseProgress,
  clearCourseProgress,
  hydrateFromBackend,
} from './progressStorage';
export { mockCourse } from './mockData';
export {
  getSkillProgress,
  getSkillsForModule,
  getCurrentFocus,
  getSkillsEarnedForModule,
  getImprovementLine,
  SKILL_CONFIG,
} from './skills';
export type { SkillId, SkillProgress } from './skills';
