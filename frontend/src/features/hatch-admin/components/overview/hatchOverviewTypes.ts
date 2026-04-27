export type ModuleThroughputRow = {
  moduleId: string;
  title: string;
  passRate: number;
  avgScore: number | null;
  repCount: number;
};

export type ScoreBucketRow = { label: string; count: number };

export type CompletionPointLite = { date: string; completion_pct: number };
