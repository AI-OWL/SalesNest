export type ModuleStatus = 'live' | 'draft' | 'in_review' | 'archived';
export type ModuleTrack = 'new_hire' | 'experienced' | 'custom';
export type ModuleSource = 'dna' | 'wizard' | 'upload' | 'manual';
export type SkillCategory =
  | 'objections'
  | 'discovery'
  | 'pitch_flow'
  | 'closing'
  | 'technical'
  | 'competitor';

/** ISO strings , safe across RSC → client serialization */
export interface LabModule {
  id: string;
  /** Parent Hatch course , used for admin links and detail context */
  courseId: string;
  title: string;
  track: ModuleTrack;
  source: ModuleSource;
  status: ModuleStatus;
  skillCategories: SkillCategory[];
  sectionCount: number;
  estimatedMins: number;
  completionPct: number;
  avgScore: number | null;
  sessionCount: number;
  lastUpdatedAt: string;
  createdAt: string;
  createdBy: string;
  publishedAt: string | null;
  coverColor: string;
  /** From Hatch module , used for history / practice filters */
  hasMilestoneCall?: boolean;
  hasAssessmentQuiz?: boolean;
  /** Optional , last session scores for expanded row */
  recentSessionScores?: { repName: string; score: number }[];
}

export interface LabStats {
  publishedCount: number;
  draftCount: number;
  reviewCount: number;
  avgScore: number | null;
  aiQualityScore: number | null;
  totalModules: number;
}

export type LabActivityType =
  | 'created'
  | 'published'
  | 'updated'
  | 'reviewed'
  | 'generated'
  | 'dna_refresh';

export interface LabActivity {
  id: string;
  type: LabActivityType;
  title: string;
  description: string;
  occurredAt: string;
  accentColor: string;
}

export type AIRecommendationSeverity = 'signal' | 'pivot' | 'info';
export type AIRecommendationType =
  | 'generate_module'
  | 'publish_draft'
  | 'assign_review'
  | 'update_module';

export interface AIRecommendation {
  id: string;
  type: AIRecommendationType;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  severity: AIRecommendationSeverity;
  source: string;
}

export interface LabWorkspaceMeta {
  name: string;
  industry: string;
  dnaLastRefreshed: string | null;
}

export interface LabPageData {
  stats: LabStats;
  modules: LabModule[];
  recentActivity: LabActivity[];
  recommendations: AIRecommendation[];
  workspace: LabWorkspaceMeta;
}
