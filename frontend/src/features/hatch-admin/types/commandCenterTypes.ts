/** Shared command-center contract for admin overview + extracted UI components. */

export type CoachingBriefBlock = {
  title: string;
  body: string;
};

export type CoachingSignal = {
  /** CSS color string (e.g. hsl(var(--success))) for the dot */
  color: string;
  label: string;
  body: string;
};

export type FocusWeakItem = {
  name: string;
  pct: number;
};

export type TeamFocusArea = {
  description: string;
  weakest: FocusWeakItem[];
};

/** Eight voice dimensions aligned with home dashboard radar labels. */
export const SKILL_RADAR_DIMENSIONS = [
  'Empathy',
  'Confidence',
  'Objection Handling',
  'Clarity',
  'Pacing',
  'Active Listening',
  'Closing',
  'Rapport',
] as const;

export type SkillRadarDimension = (typeof SKILL_RADAR_DIMENSIONS)[number];

export type SkillRadarRepSeries = {
  name: string;
  initials: string;
  /** Canonical contact email when known (Team roster / Hatch progress). */
  email?: string | null;
  /** Stable profile id when merged from heatmap / enrollment. */
  user_id?: string;
  /** Hatch course cohort id for team filtering. */
  team_id?: string;
  /** Observed average from Hatch progress / leaderboard when available. */
  observed_skill_score?: number;
  /** subject -> score 0 to 100 */
  dimensions: Record<SkillRadarDimension, number>;
};

export type PipelineCard = {
  rep_name: string;
  track?: string;
  progress?: number;
  meta?: string;
  certified_date?: string;
};

export type VelocityPoint = {
  week: string;
  avg_days: number;
  /** When derived from completion analytics, shown in hover tooltip */
  module_completion_pct?: number;
};

export type LivePulseEvent =
  | {
      type: 'simulation_completed';
      time: string;
      rep_name: string;
      score: number;
      quote: string;
    }
  | {
      type: 'rep_certified';
      time: string;
      name: string;
      track: string;
      note: string;
    }
  | {
      type: 'course_generated';
      time: string;
      course_name: string;
    };

/** Legacy 4-column matrix row (unchanged layout). */
export type SkillMatrixRow = {
  name: string;
  initials: string;
  scores: { pitch: number; objections: number; technical: number; closing: number };
  /** When known (heatmap / enrollment merge), used to dedupe radar rows */
  user_id?: string;
};

export type RepDetail = {
  /** Stable id when merged from heatmap / enrollment (for deep links). */
  user_id?: string | null;
  name: string;
  initials: string;
  role: string;
  moduleLabel: string;
  sessionsCount: number;
  dimensions: Record<SkillRadarDimension, number>;
  session_history: { label: string; score: number }[];
  strengths: string[];
  gaps: string[];
  recent_sessions: { title: string; date: string; score: number }[];
  ai_coaching_notes: string;
};

export type WorkspaceKpiSnapshot = {
  enrolled: number;
  enrolled_delta: number | null;
  avg_completion: number;
  avg_completion_delta: number | null;
  sessions: number;
  sessions_delta: number | null;
  graduated: number;
  graduated_delta: number | null;
};

export type TeamAnalyticsLite = {
  completion_over_time: { date: string; completion_pct: number }[];
  score_distribution?: { label: string; count: number }[];
  heatmap: {
    module_id: string;
    module_title: string;
    user_id: string;
    rep_name: string;
    score: number | null;
    status: string;
    end_of_module_voice_enabled?: boolean;
    voice_practice_passed?: boolean | null;
    voice_practice_attempts?: number;
    voice_practice_last_score?: number | null;
  }[];
  modules_published: number;
  workspace_kpis?: WorkspaceKpiSnapshot | null;
  range_days?: number;
  start_date?: string | null;
  end_date?: string | null;
} | null;

export type CommandCenterResponse = {
  metrics: {
    active_reps: number;
    active_reps_delta: number | null;
    avg_days_to_ready: number;
    sim_mastery_pct: number;
    active_modules: number;
  };
  velocity_trend: VelocityPoint[];
  live_pulse: LivePulseEvent[];
  weekly_insight: string;
  skill_matrix: SkillMatrixRow[];
  coaching_brief: CoachingBriefBlock;
  sessions_this_week: number;
  signals: CoachingSignal[];
  company_dna_ready: boolean;
  team_focus_area: TeamFocusArea;
  skill_radar_reps: SkillRadarRepSeries[];
  rep_details: RepDetail[];
  pipeline: {
    learning: PipelineCard[];
    simulating: PipelineCard[];
    certified: PipelineCard[];
  };
};
