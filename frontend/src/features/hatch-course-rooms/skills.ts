/**
 * Frontend-only skill model for Hatch Course Rooms.
 * Maps modules to skills and derives progress from completion (localStorage).
 * TODO: Replace with real scoring/API when backend supports it.
 */

import { getCompletedBlocks } from './progressStorage';
import type { Course, Module } from './types';

export type SkillId =
  | 'discovery'
  | 'listening'
  | 'objections'
  | 'value_framing'
  | 'closing'
  | 'next_steps';

export interface SkillProgress {
  id: SkillId;
  label: string;
  level: number;
  progress: number;
  earnedToday?: number;
}

const SKILL_CONFIG: Record<
  SkillId,
  { label: string; tier: 'foundation' | 'mid' | 'advanced' }
> = {
  discovery: { label: 'Discovery', tier: 'foundation' },
  listening: { label: 'Active Listening', tier: 'foundation' },
  objections: { label: 'Objection Handling', tier: 'mid' },
  value_framing: { label: 'Value Framing', tier: 'mid' },
  closing: { label: 'Closing', tier: 'advanced' },
  next_steps: { label: 'Next Steps', tier: 'advanced' },
};

/** Map module id/title to skill tags (for display and "skills earned" in this mission). */
export function getSkillsForModule(moduleId: string, moduleTitle: string): SkillId[] {
  const t = moduleTitle.toLowerCase();
  if (t.includes('listen') || t.includes('discovery') || moduleId === 'mod-1') {
    return ['discovery', 'listening'];
  }
  if (t.includes('budget') || t.includes('objection') || moduleId === 'mod-2') {
    return ['objections', 'value_framing'];
  }
  if (t.includes('clos') || t.includes('next step') || moduleId === 'mod-3') {
    return ['closing', 'next_steps'];
  }
  return ['discovery'];
}

/** Current focus label for course/module (e.g. "Discovery Calls"). */
export function getCurrentFocus(courseTitle: string, activeModule?: Module | null): string {
  if (activeModule) {
    const skills = getSkillsForModule(activeModule.id, activeModule.title);
    if (skills.includes('discovery') || skills.includes('listening')) return 'Discovery Calls';
    if (skills.includes('objections') || skills.includes('value_framing')) return 'Budget & Objections';
    if (skills.includes('closing') || skills.includes('next_steps')) return 'Closing & Next Steps';
    return activeModule.title;
  }
  return courseTitle;
}

const MAX_LEVEL = 3;
const PROGRESS_PER_MODULE = 33;

/**
 * Derive skill progress from completed modules (localStorage).
 * TODO: Replace with API when real scoring exists.
 */
export function getSkillProgress(course: Course, courseId: string): SkillProgress[] {
  const bySkill: Record<SkillId, { completed: number; total: number }> = {
    discovery: { completed: 0, total: 0 },
    listening: { completed: 0, total: 0 },
    objections: { completed: 0, total: 0 },
    value_framing: { completed: 0, total: 0 },
    closing: { completed: 0, total: 0 },
    next_steps: { completed: 0, total: 0 },
  };

  course.modules.forEach((mod) => {
    const skills = getSkillsForModule(mod.id, mod.title);
    const completed = getCompletedBlocks(courseId, mod.id).size;
    const total = mod.blocks.length;
    const moduleProgress = total > 0 ? completed / total : 0;
    skills.forEach((skillId) => {
      bySkill[skillId].total += 1;
      if (moduleProgress >= 1) bySkill[skillId].completed += 1;
    });
  });

  return (Object.keys(bySkill) as SkillId[]).map((id) => {
    const { completed, total } = bySkill[id];
    const rawProgress = total > 0 ? (completed / total) * 100 : 0;
    const level = total > 0 ? Math.min(MAX_LEVEL, Math.floor((completed / total) * (MAX_LEVEL + 1))) : 0;
    const progress = Math.round(rawProgress);
    return {
      id,
      label: SKILL_CONFIG[id].label,
      level,
      progress,
      earnedToday: undefined,
    };
  });
}

/** Skills earned when completing a specific module (for "Skills earned in this mission"). */
export function getSkillsEarnedForModule(moduleId: string, moduleTitle: string): SkillId[] {
  return getSkillsForModule(moduleId, moduleTitle);
}

/** One-line improvement message (e.g. "Discovery & Active Listening"). */
export function getImprovementLine(skillIds: SkillId[]): string {
  const labels = skillIds.map((id) => SKILL_CONFIG[id].label);
  if (labels.length === 0) return 'your approach';
  if (labels.length === 1) return labels[0];
  return labels.slice(0, -1).join(', ') + ' & ' + labels[labels.length - 1];
}

export { SKILL_CONFIG };
