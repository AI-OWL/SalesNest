import type { AdminAssignedScenarioRow } from '@/features/hatch-admin/api';
import type { PlaygroundScenario } from '@/features/playground/api';

/** Map an admin-created Training Hub scenario row to the shared playground card shape. */
export function adminRowToPlaygroundScenario(row: AdminAssignedScenarioRow): PlaygroundScenario {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    difficulty: row.difficulty,
    tags: row.objection_patterns?.slice(0, 4) ?? [],
    persona_name: row.persona_name,
    persona_disc_type: row.persona_disc_type ?? null,
    sort_order: 0,
    created_at: row.created_at,
    opening_line: row.opening_line ?? null,
    situation_brief: row.situation_brief ?? row.description,
    assignee_count: row.assignees?.length ?? 0,
    ...(row.assignees?.length ? { source: 'assigned' as const } : {}),
  };
}
