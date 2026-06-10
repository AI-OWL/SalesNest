export type ModuleThroughputRow = {
  moduleId: string;
  title: string;
  passRate: number;
  avgScore: number | null;
  repCount: number;
  format?: 'live_sim' | 'async' | 'quiz' | 'milestone';
  healthStatus?: 'on_track' | 'at_risk' | 'behind';
};

export type ScoreBucketRow = { label: string; count: number };

export type CompletionPointLite = { date: string; completion_pct: number };
