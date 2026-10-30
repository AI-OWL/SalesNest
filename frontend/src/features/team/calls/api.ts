import { api } from '@/lib/api/authFetch';

export type TeamCallScoreBand = 'strong' | 'on_track' | 'needs_work' | 'unscored';
export type TeamCallType = 'practice' | 'uploaded';

export interface TeamCallRep {
  id: string;
  name: string;
}

export interface TeamCallItem {
  id: string;
  title: string;
  call_type: TeamCallType;
  score: number | null;
  score_band: TeamCallScoreBand;
  duration_seconds: number | null;
  occurred_at: string | null;
  rep: TeamCallRep;
  has_transcript: boolean;
  transcript_href: string;
  analysis_href: string;
}

export interface TeamCallsDistribution {
  strong: number;
  on_track: number;
  needs_work: number;
  unscored: number;
}

export interface TeamCallsTrendPoint {
  date: string;
  average_score: number | null;
}

export interface TeamCallHighlight {
  id: string;
  title: string;
  score: number;
  rep_name: string;
}

export interface TeamCallsSummary {
  average_score: number | null;
  total_calls: number;
  distribution: TeamCallsDistribution;
  trend: TeamCallsTrendPoint[];
  best: TeamCallHighlight | null;
  latest: TeamCallHighlight | null;
}

export interface TeamCallsResponse {
  summary: TeamCallsSummary;
  items: TeamCallItem[];
  total: number;
  reps: TeamCallRep[];
}

export type TeamCallsSort = 'newest' | 'oldest' | 'score_desc' | 'score_asc';
export type TeamCallsDateRange = '7d' | '30d' | 'all';
export type TeamCallsScoreFilter = 'all' | TeamCallScoreBand;

export interface TeamCallsQuery {
  search?: string;
  repId?: string;
  scoreBand?: TeamCallsScoreFilter;
  callType?: TeamCallType;
  dateRange?: TeamCallsDateRange;
  sort?: TeamCallsSort;
  page?: number;
  pageSize?: number;
}

export function teamCallsQueryKey(q: TeamCallsQuery) {
  return ['team-calls', q] as const;
}

export async function fetchTeamCalls(q: TeamCallsQuery = {}): Promise<TeamCallsResponse> {
  const params = new URLSearchParams();
  if (q.search) params.set('search', q.search);
  if (q.repId && q.repId !== 'all') params.set('rep_id', q.repId);
  if (q.scoreBand && q.scoreBand !== 'all') params.set('score_band', q.scoreBand);
  params.set('call_type', q.callType ?? 'practice');
  params.set('date_range', q.dateRange ?? 'all');
  params.set('sort', q.sort ?? 'newest');
  params.set('page', String(q.page ?? 1));
  params.set('page_size', String(q.pageSize ?? 10));

  const res = await api.get<TeamCallsResponse>(`/api/team/calls?${params.toString()}`);
  if (res.error || !res.data) {
    throw new Error(res.error || 'Failed to load team calls');
  }
  return res.data;
}
