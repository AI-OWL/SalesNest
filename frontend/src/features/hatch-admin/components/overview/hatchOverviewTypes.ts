import type { ModulePerformanceStatus } from '@/features/team/getModulePerformanceStatus';

export type ModuleThroughputRow = {
  moduleId: string;
  title: string;
  /** Passed ÷ completed attempts; null when no completed attempts. */
  passRate: number | null;
  /** Avg score among completed attempts with scores; null when none. */
  avgScore: number | null;
  assignedCount: number;
  completedCount: number;
  passedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  /** @deprecated alias of assignedCount for older overview cards */
  repCount: number;
  format?: 'live_sim' | 'async' | 'quiz' | 'milestone';
  status: ModulePerformanceStatus;
  orderIndex?: number;
  courseId?: string | null;
  courseTitle?: string;
  /** Due / requirement copy — "Ongoing" until real due-date / requirement fields exist. */
  requirementLabel: string;
};

export type ScoreBucketRow = { label: string; count: number };

export type CompletionPointLite = { date: string; completion_pct: number };
