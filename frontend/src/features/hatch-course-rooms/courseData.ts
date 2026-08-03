/**
 * Course data access , single place to swap mock for AI/API.
 *
 * Contract: callers expect Course (id, title, description, modules[]).
 * Each Module: id, title, description, difficulty, estMinutes, blocks[].
 * Each Block: type (BlockType), id, title, content (shape depends on type).
 *
 * When connecting AI: replace getCourse to fetch from your API and return
 * the same Course shape. Buildings (PipelineView) and
 * BlockRenderer will work unchanged as long as the JSON matches these types.
 */

import type { Course } from './types';
import { mockCourseSalesFundamentals, mockCourseDealSimulation } from './mockData';

export function getCourse(courseId: string): Course {
  if (courseId === mockCourseDealSimulation.id) {
    return mockCourseDealSimulation as Course;
  }
  if (courseId === mockCourseSalesFundamentals.id) {
    return mockCourseSalesFundamentals as Course;
  }
  return mockCourseDealSimulation as Course;
}

/**
 * Future: async when using API/AI.
 * export async function getCourse(courseId: string): Promise<Course> {
 *   const res = await fetch(`/api/courses/${courseId}`);
 *   const data = await res.json();
 *   return data as Course; // or validate with zod
 * }
 */
