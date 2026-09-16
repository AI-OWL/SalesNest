/**
 * Frontend-only completion state per block.
 * Keyed by courseId + moduleId; stored in localStorage.
 */

const STORAGE_KEY_PREFIX = 'hatch-course-rooms-completion-';

function storageKey(courseId: string, moduleId: string): string {
  return `${STORAGE_KEY_PREFIX}${courseId}-${moduleId}`;
}

export interface CompletionState {
  completedBlockIds: string[];
}

function loadRaw(courseId: string, moduleId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey(courseId, moduleId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CompletionState;
    return Array.isArray(parsed.completedBlockIds) ? parsed.completedBlockIds : [];
  } catch {
    return [];
  }
}

function saveRaw(courseId: string, moduleId: string, completedBlockIds: string[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      storageKey(courseId, moduleId),
      JSON.stringify({ completedBlockIds } as CompletionState)
    );
  } catch {
    // ignore
  }
}

/**
 * Get the set of completed block IDs for a module.
 */
export function getCompletedBlocks(courseId: string, moduleId: string): Set<string> {
  return new Set(loadRaw(courseId, moduleId));
}

/**
 * Mark a block as completed (or not) for a module.
 */
export function setBlockCompleted(
  courseId: string,
  moduleId: string,
  blockId: string,
  completed: boolean
): void {
  const ids = loadRaw(courseId, moduleId);
  const set = new Set(ids);
  if (completed) {
    set.add(blockId);
  } else {
    set.delete(blockId);
  }
  saveRaw(courseId, moduleId, Array.from(set));
}

/**
 * Module progress: completedBlocks / totalBlocks (0–100).
 */
export function getModuleProgress(
  courseId: string,
  moduleId: string,
  totalBlocks: number
): number {
  if (totalBlocks === 0) return 0;
  const completed = loadRaw(courseId, moduleId).length;
  return Math.round((completed / totalBlocks) * 100);
}

/**
 * Course progress: average of all module progress, or total completed / total blocks.
 */
export function getCourseProgress(course: { id: string; modules: { id: string; blocks: unknown[] }[] }): number {
  if (!course.modules.length) return 0;
  let totalBlocks = 0;
  let totalCompleted = 0;
  course.modules.forEach((mod) => {
    const n = mod.blocks.length;
    totalBlocks += n;
    totalCompleted += loadRaw(course.id, mod.id).length;
  });
  if (totalBlocks === 0) return 0;
  return Math.round((totalCompleted / totalBlocks) * 100);
}

/**
 * Hydrate localStorage from backend progress (additive only — never removes progress).
 * Called when the store loads a module to merge any backend-tracked completions.
 */
export function hydrateFromBackend(
  courseId: string,
  moduleId: string,
  completedBlockIds: string[]
): void {
  if (typeof window === 'undefined' || completedBlockIds.length === 0) return;
  const existing = new Set(loadRaw(courseId, moduleId));
  let changed = false;
  for (const id of completedBlockIds) {
    if (!existing.has(id)) {
      existing.add(id);
      changed = true;
    }
  }
  if (changed) {
    saveRaw(courseId, moduleId, Array.from(existing));
  }
}

// ---------------------------------------------------------------------------
// AI Call block status (Success required to unlock next module)
// ---------------------------------------------------------------------------

const CALL_STATUS_KEY_PREFIX = 'hatch-course-rooms-call-status-';

function callStatusKey(courseId: string, moduleId: string): string {
  return `${CALL_STATUS_KEY_PREFIX}${courseId}-${moduleId}`;
}

export type CallStatus = 'success' | 'pending' | null;

function normalizeProgressStatus(raw: string | null | undefined): 'completed' | 'in_progress' | 'not_started' | null {
  if (raw == null || raw === '') return null;
  const s = raw.toLowerCase().replace(/-/g, '_');
  if (s === 'completed') return 'completed';
  if (s === 'in_progress') return 'in_progress';
  return 'not_started';
}

/**
 * Whether the My training / pipeline map should show a module as fully complete.
 * Prefer server `progress_status` from enrollment when present so stale localStorage
 * (`hatch-course-rooms-call-status-*`) cannot mark a module done ahead of the backend.
 */
export function isPipelineModuleComplete(courseId: string, module: { id: string; progressStatus?: string | null }): boolean {
  const ps = normalizeProgressStatus(module.progressStatus ?? null);
  if (ps === 'completed') return true;
  if (ps === 'in_progress' || ps === 'not_started') return false;
  return getCallStatus(courseId, module.id) === 'success';
}

export function getCallStatus(courseId: string, moduleId: string): CallStatus {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(callStatusKey(courseId, moduleId));
    if (raw === 'success') return 'success';
    if (raw === 'pending') return 'pending';
    return null;
  } catch {
    return null;
  }
}

export function setCallStatus(courseId: string, moduleId: string, status: CallStatus): void {
  if (typeof window === 'undefined') return;
  try {
    if (status === null) {
      localStorage.removeItem(callStatusKey(courseId, moduleId));
    } else {
      localStorage.setItem(callStatusKey(courseId, moduleId), status);
    }
  } catch {
    // ignore
  }
}

/**
 * Clear all progress for a course (completion + call status) so every module shows as not completed.
 * Useful for testing unlock flow. Pass the course's module ids.
 */
export function clearCourseProgress(courseId: string, moduleIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    moduleIds.forEach((moduleId) => {
      localStorage.removeItem(storageKey(courseId, moduleId));
      localStorage.removeItem(callStatusKey(courseId, moduleId));
      localStorage.removeItem(flowIndexKey(moduleId));
      localStorage.removeItem(flowTotalKey(moduleId));
      localStorage.removeItem(flowBlockKey(moduleId));
      localStorage.removeItem(assessmentSessionKey(moduleId));
    });
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Module screen-flow index (which lesson/screen the learner is on — "4 / 10")
// ---------------------------------------------------------------------------

const FLOW_INDEX_KEY_PREFIX = 'hatch-module-flow-index-';
const FLOW_TOTAL_KEY_PREFIX = 'hatch-module-flow-total-';
const FLOW_BLOCK_KEY_PREFIX = 'hatch-module-flow-block-';

function flowIndexKey(moduleId: string): string {
  return `${FLOW_INDEX_KEY_PREFIX}${moduleId}`;
}

function flowTotalKey(moduleId: string): string {
  return `${FLOW_TOTAL_KEY_PREFIX}${moduleId}`;
}

function flowBlockKey(moduleId: string): string {
  return `${FLOW_BLOCK_KEY_PREFIX}${moduleId}`;
}

/** Current screen/lesson index for a module (0-based), from the learn experience. */
export function getModuleFlowIndex(moduleId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(flowIndexKey(moduleId));
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

/** Total screens/lessons last seen in the learn experience for this module. */
export function getModuleFlowTotal(moduleId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(flowTotalKey(moduleId));
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function setModuleFlowIndex(moduleId: string, index: number, total?: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(flowIndexKey(moduleId), String(Math.max(0, Math.floor(index))));
    if (typeof total === 'number' && Number.isFinite(total) && total > 0) {
      localStorage.setItem(flowTotalKey(moduleId), String(Math.floor(total)));
    }
  } catch {
    // ignore
  }
}

/** Outline block id for the learner's current screen (parent block when read parts expand). */
export function getModuleFlowBlockId(moduleId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(flowBlockKey(moduleId))?.trim() || '';
    return raw || null;
  } catch {
    return null;
  }
}

export function setModuleFlowBlockId(moduleId: string, blockId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const id = blockId?.trim() || '';
    if (!id) {
      localStorage.removeItem(flowBlockKey(moduleId));
      return;
    }
    localStorage.setItem(flowBlockKey(moduleId), id);
  } catch {
    // ignore
  }
}

export function clearModuleFlowIndex(moduleId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(flowIndexKey(moduleId));
    localStorage.removeItem(flowTotalKey(moduleId));
    localStorage.removeItem(flowBlockKey(moduleId));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Module assessment voice session id (mentor debrief needs this after remount)
// ---------------------------------------------------------------------------

const ASSESSMENT_SESSION_KEY_PREFIX = 'hatch-module-assessment-session-';

function assessmentSessionKey(moduleId: string): string {
  return `${ASSESSMENT_SESSION_KEY_PREFIX}${moduleId}`;
}

/** Last in-module assessment training session id for mentor debrief. */
export function getModuleAssessmentSessionId(moduleId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(assessmentSessionKey(moduleId))?.trim() || '';
    return raw || null;
  } catch {
    return null;
  }
}

export function setModuleAssessmentSessionId(moduleId: string, sessionId: string): void {
  if (typeof window === 'undefined') return;
  const sid = sessionId.trim();
  if (!sid) return;
  try {
    localStorage.setItem(assessmentSessionKey(moduleId), sid);
  } catch {
    // ignore
  }
}

export function clearModuleAssessmentSessionId(moduleId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(assessmentSessionKey(moduleId));
  } catch {
    // ignore
  }
}
