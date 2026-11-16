import { api } from '@/lib/api/authFetch';

export type AssignmentType = 'module' | 'scenario' | 'course' | 'custom_task';

export type PickerRep = {
  user_id: string;
  full_name?: string | null;
  email?: string | null;
  role: string;
  account_joined_at?: string | null;
  hatch_enrolled_at?: string | null;
  practice_hours?: number | null;
  modules_completed: number;
  modules_total: number;
  scenarios_practiced?: number | null;
  overall_pct?: number | null;
};

export type TeamListItem = {
  id: string;
  name: string;
  description?: string | null;
  member_count: number;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type TeamMember = {
  user_id: string;
  full_name?: string | null;
  role: string;
  account_joined_at?: string | null;
  hatch_enrolled_at?: string | null;
  joined_team_at: string;
};

export type TeamAssignment = {
  id: string;
  assignment_type: AssignmentType;
  ref_id?: string | null;
  title: string;
  note?: string | null;
  due_at?: string | null;
  assigned_by?: string | null;
  created_at: string;
  my_completed?: boolean | null;
  completion_pct?: number | null;
  overdue_count?: number | null;
};

export type AdminTeamDetail = {
  id: string;
  name: string;
  description?: string | null;
  organization_id: string;
  version: number;
  filter_snapshot?: Record<string, unknown> | null;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
  members: TeamMember[];
  assignments: TeamAssignment[];
};

export type RepTeamDetail = {
  id: string;
  name: string;
  description?: string | null;
  archived_at?: string | null;
  membership_active: boolean;
  friendly_message?: string | null;
  members: TeamMember[];
  assignments: TeamAssignment[];
};

export type TeamPerformance = {
  member_count: number;
  team_avg_score?: number | null;
  assignment_completion_pct?: number | null;
  overdue_count: number;
  members: Array<{
    user_id: string;
    full_name?: string | null;
    overall_pct?: number | null;
    practice_hours?: number | null;
    last_practice_at?: string | null;
    modules_completed: number;
    assignment_completion_pct?: number | null;
  }>;
  skills: Array<{
    skill_id: string;
    skill_name: string;
    avg_score?: number | null;
    sample_size: number;
  }>;
  skills_available: boolean;
  weak_skills: string[];
  assignments: TeamAssignment[];
};

export type SuggestionGroup = {
  key: string;
  name: string;
  rationale: string;
  user_ids: string[];
  count: number;
  ai_labeled: boolean;
};

export type RepPickerFilters = {
  search?: string;
  practice_hours_min?: number;
  practice_hours_max?: number;
  modules_completed_min?: number;
  modules_completed_max?: number;
  scenarios_practiced_min?: number;
  scenarios_practiced_max?: number;
  overall_pct_min?: number;
  overall_pct_max?: number;
};

export async function fetchTeams() {
  return api.get<TeamListItem[]>('/api/teams');
}

export async function fetchTeam(id: string) {
  return api.get<AdminTeamDetail | RepTeamDetail>(`/api/teams/${id}`);
}

export async function fetchTeamPerformance(id: string) {
  return api.get<TeamPerformance>(`/api/teams/${id}/performance`);
}

export async function fetchPickerReps(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  return api.get<{ items: PickerRep[]; total: number; page: number; page_size: number }>(
    `/api/teams/picker/reps?${q.toString()}`,
  );
}

export async function resolvePicker(filters: RepPickerFilters) {
  return api.post<{ count: number; user_ids: string[]; capped: boolean; cap: number }>(
    '/api/teams/picker/resolve',
    filters,
  );
}

export async function fetchSuggestions() {
  return api.post<{ groups: SuggestionGroup[] }>('/api/teams/suggestions', {});
}

export async function parseFilter(text: string) {
  return api.post<{ filters: RepPickerFilters; source: string }>('/api/teams/parse-filter', {
    text,
  });
}

export async function createTeam(
  body: {
    name: string;
    description?: string;
    member_ids: string[];
    resolve_filter?: RepPickerFilters;
    added_source?: string;
    filter_snapshot?: Record<string, unknown>;
    assignments?: Array<{
      assignment_type: AssignmentType;
      ref_id?: string;
      title: string;
      note?: string;
      due_at?: string;
    }>;
  },
  idempotencyKey: string,
) {
  return api.post<AdminTeamDetail>('/api/teams', body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export async function patchTeam(
  id: string,
  body: { name?: string; description?: string; version: number },
) {
  return api.patch<AdminTeamDetail>(`/api/teams/${id}`, body);
}

export async function archiveTeam(id: string) {
  return api.post<AdminTeamDetail>(`/api/teams/${id}/archive`, {});
}

export async function removeMember(teamId: string, userId: string) {
  return api.delete<AdminTeamDetail>(`/api/teams/${teamId}/members/${userId}`);
}

export async function addMembers(teamId: string, userIds: string[]) {
  return api.post<AdminTeamDetail>(`/api/teams/${teamId}/members`, {
    user_ids: userIds,
    added_source: 'manual',
  });
}

export async function createAssignment(
  teamId: string,
  body: {
    assignment_type: AssignmentType;
    ref_id?: string;
    title: string;
    note?: string;
    due_at?: string;
  },
) {
  return api.post<TeamAssignment>(`/api/teams/${teamId}/assignments`, body);
}

export async function completeAssignment(teamId: string, assignmentId: string) {
  return api.post<TeamAssignment>(`/api/teams/${teamId}/assignments/${assignmentId}/complete`, {});
}
