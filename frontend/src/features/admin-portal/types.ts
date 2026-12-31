/** Mirrors apps/api/app/features/admin_portal/schemas.py. */
type N<T> = T | null;

export type SkillKey = 'discovery' | 'listening' | 'value' | 'objection_handling' | 'closing';
export type Visibility = 'all_data' | 'team_only' | 'personal_only';
export type Privacy = 'private' | 'public';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Source = 'all' | 'practice' | 'real';
export type Option = { id: string; label: string };

export type AdminContext = {
  org_id: string;
  org_name: string;
  user_id: string;
  visibility: Visibility;
  teams: Option[];
  reps: Option[];
  skills: Option[];
  languages: Option[];
  call_types: string[];
  channels: string[];
  ai_enabled: boolean;
};

export type DrillTrigger = { skill_id: SkillKey; below: number; enabled: boolean };
export type CrmSource = 'summary' | 'outcome' | 'overall' | 'objections' | 'client_name' | 'occurred_at' | 'weakest_skill';
export type CrmRule = { source: CrmSource; target_field: string; enabled: boolean };
export type SavedReport = { name: string; columns: string[]; source: Source; call_type: N<string>; team_id: N<string>; days: number };

export type Settings = {
  defaults: { pass_score: number; concern_score: number; default_due_days: number };
  routing_rules: { min_duration_seconds: number; excluded_channels: string[] };
  privacy_rules: { hide_client_names: boolean; retention_days: N<number> };
  roleplay_settings: {
    default_privacy: Privacy;
    default_language: string;
    enabled_languages: string[];
    multi_party_enabled: boolean;
    screen_aware_enabled: boolean;
    guidelines?: Guideline[];
  };
  automation_rules: { drill_triggers: DrillTrigger[]; crm_rules: CrmRule[]; auto_briefs: boolean; brief_lead_hours: number };
  saved_reports: SavedReport[];
  updated_at: N<string>;
};

export type Moment = {
  id: string;
  kind: 'intervene' | 'reinforce';
  rep_id: string;
  rep_name: string;
  source: 'practice' | 'real';
  captured: boolean;
  activity_id: string;
  title: N<string>;
  label: string;
  quote: N<string>;
  note: N<string>;
  score: N<number>;
  skill_id: N<SkillKey>;
  occurred_at: string;
};
export type Coaching = { pass_score: number; moments: Moment[] };

export type Activity = {
  id: string;
  source: 'practice' | 'real';
  rep_id: string;
  rep_name: string;
  title: N<string>;
  call_type: string;
  occurred_at: string;
  duration_seconds: N<number>;
  overall: N<number>;
  passed: N<boolean>;
  captured: boolean;
};
export type Report = { total: number; rows: Activity[] };
export type PlaylistInput = { name: string; description: N<string>; call_ids: string[] };
export type Playlist = { id: string; name: string; description: N<string>; calls: Activity[]; editable: boolean; updated_at: string };

export type Persona = {
  persona_name: string;
  job_title: string;
  company: string;
  disc_type: 'D' | 'I' | 'S' | 'C';
  tone: string;
  situation: string;
  goal: string;
  opening_line: string;
  objections: string[];
  stakeholders: string[];
  screen_context: string;
};
export type BotInput = {
  name: string;
  description: N<string>;
  call_type: N<string>;
  difficulty: Difficulty;
  privacy_mode: Privacy;
  language: string;
  persona_config: Persona;
  grounding_doc_ids: string[];
  pack_name: N<string>;
  parent_bot_id?: N<string>;
};
export type Bot = BotInput & {
  id: string;
  scenario_id: N<string>;
  created_by_name: N<string>;
  is_mine: boolean;
  sessions: number;
  avg_score: N<number>;
  created_at: string;
  updated_at: string;
};

export type AssignmentInput = {
  bot_id?: string;
  skill_id?: string;
  rep_ids: string[];
  team_id?: string;
  source_type: 'manual' | 'coaching_moment' | 'kota';
  due_at?: string;
  note?: string;
};
export type Assignment = {
  id: string;
  rep_id: string;
  rep_name: string;
  title: string;
  bot_id: N<string>;
  skill_id: N<SkillKey>;
  team_name: N<string>;
  source_type: string;
  status: 'assigned' | 'overdue' | 'completed' | 'cancelled';
  note: N<string>;
  due_at: N<string>;
  completed_at: N<string>;
  created_at: string;
  editable: boolean;
};

export type Criterion = { name: string; description: N<string>; weight: number; tags: string[]; skill_key: N<SkillKey> };
export type ScorecardInput = {
  name: string;
  description: N<string>;
  call_type: N<string>;
  tags: string[];
  pass_score: number;
  is_active: boolean;
  criteria: Criterion[];
};
export type Scorecard = ScorecardInput & { id: string; criteria: (Criterion & { id: string })[]; updated_at: string };
export type ScorecardTest = {
  activity_id: string;
  overall: N<number>;
  passed: N<boolean>;
  summary: string;
  criteria: { criterion_id: string; name: string; weight: number; score: N<number>; evidence: string; rationale: string }[];
  model: string;
};

/** `source` is the document it was extracted from; null when typed. */
export type Guideline = { text: string; source: N<string> };
export type Guidelines = { guidelines: Guideline[]; changes: AuditLog[] };
export type GroundingDoc = { id: string; title: string };
export type AuditLog = { id: string; action: string; summary: string; actor_name: N<string>; created_at: string };

export type Membership = {
  id: string;
  team_id: string;
  team_name: string;
  user_id: string;
  name: string;
  workspace_role: string;
  role: 'member' | 'lead' | 'manager';
  visibility_scope: Visibility;
};
export type VisibilityData = { admins: Option[]; memberships: Membership[] };

export type CrmPreview = {
  window_days: number;
  analyzed: number;
  crm_preview: { call_id: string; label: string; occurred_at: string; fields: { target_field: string; value: N<string> }[] }[];
};

export type Brief = {
  id: string;
  event_id: string;
  meeting_title: string;
  meeting_at: string;
  related_calls: number;
  created_at: string;
  summary: string;
  talking_points: string[];
  questions: string[];
  risks: string[];
};
export type KotaDraft = {
  kind: 'bot' | 'scorecard';
  name: string;
  description: string;
  call_type: string;
  persona_name: string;
  job_title: string;
  situation: string;
  goal: string;
  objections: string[];
  criteria: { name: string; description: string; weight: number; skill_key: N<SkillKey> }[];
};
export type KotaThread = {
  id: string;
  title: string;
  mode: 'ask' | 'create';
  is_shared: boolean;
  is_mine: boolean;
  owner_name: N<string>;
  updated_at: string;
};
export type KotaThreadDetail = KotaThread & {
  messages: { id: string; role: 'user' | 'assistant'; content: string; sources: string[]; draft: N<KotaDraft>; created_at: string }[];
};
export type Automation = {
  id: string;
  name: string;
  prompt: string;
  cadence: 'daily' | 'weekly';
  enabled: boolean;
  thread_id: N<string>;
  next_run_at: string;
  last_run_at: N<string>;
  last_error: N<string>;
};

export type KnowledgeStatus = 'unprocessed' | 'queued' | 'reading' | 'indexing' | 'extracting' | 'ready' | 'partial' | 'failed';
export type KnowledgeDoc = {
  id: string; title: string; kind: string; chars: number; pages: number; created_at: string; added_by: N<string>; removable: boolean;
  status: KnowledgeStatus; progress: number; error: N<string>; warning: N<string>; fact_count: number;
};
export type KnowledgeFact = { key: string; label: string; group: string; values: string[]; confidence: number; pages: number[] };
export type KnowledgeDetail = KnowledgeDoc & { content: string; truncated: boolean; facts: KnowledgeFact[]; embedded: boolean; retryable: boolean };
