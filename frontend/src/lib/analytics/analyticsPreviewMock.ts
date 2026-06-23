import type {
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function dateIso(daysFromStart: number): string {
  const d = new Date();
  d.setDate(d.getDate() - (13 - daysFromStart));
  return d.toISOString().slice(0, 10);
}

export const ANALYTICS_PREVIEW_REPS: HatchRepProgressRow[] = [
  {
    user_id: 'preview-1',
    full_name: 'Jordan Lee',
    email: 'jordan@example.com',
    enrollment_status: 'active',
    enrolled_at: daysAgo(21),
    completed_modules: 4,
    total_modules: 6,
    progress_percent: 68,
    avg_score: 82,
    last_active_at: daysAgo(1),
  },
  {
    user_id: 'preview-2',
    full_name: 'Sam Rivera',
    email: 'sam@example.com',
    enrollment_status: 'active',
    enrolled_at: daysAgo(18),
    completed_modules: 3,
    total_modules: 6,
    progress_percent: 54,
    avg_score: 76,
    last_active_at: daysAgo(2),
  },
  {
    user_id: 'preview-3',
    full_name: 'Alex Chen',
    email: 'alex@example.com',
    enrollment_status: 'active',
    enrolled_at: daysAgo(14),
    completed_modules: 2,
    total_modules: 6,
    progress_percent: 41,
    avg_score: 71,
    last_active_at: daysAgo(4),
  },
  {
    user_id: 'preview-4',
    full_name: 'Morgan Patel',
    email: 'morgan@example.com',
    enrollment_status: 'active',
    enrolled_at: daysAgo(10),
    completed_modules: 5,
    total_modules: 6,
    progress_percent: 84,
    avg_score: 88,
    last_active_at: daysAgo(0),
  },
];

export const ANALYTICS_PREVIEW_COMPLETION = Array.from({ length: 14 }, (_, i) => ({
  date: dateIso(i),
  completion_pct: Math.round(22 + i * 3.2),
}));

export const ANALYTICS_PREVIEW_HEATMAP: HatchTeamHeatmapCell[] = [
  {
    module_id: 'm1',
    module_title: 'Discovery call',
    user_id: 'preview-2',
    rep_name: 'Sam Rivera',
    score: 40,
    status: 'in_progress',
  },
  {
    module_id: 'm2',
    module_title: 'Objection handling',
    user_id: 'preview-3',
    rep_name: 'Alex Chen',
    score: 35,
    status: 'in_progress',
  },
  {
    module_id: 'm3',
    module_title: 'Closing techniques',
    user_id: 'preview-1',
    rep_name: 'Jordan Lee',
    score: 85,
    status: 'passed',
  },
];
