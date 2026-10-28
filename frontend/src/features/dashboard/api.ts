import { api } from '@/lib/api/authFetch';
import type {
  ChartPreference,
  HeroChartMetricKey,
  HeroChartResponse,
  HeroChartWindowKey,
  ImprovementMetricKey,
  RepImprovementResponse,
} from './types';

async function unwrap<T>(promise: Promise<{ data: T | null; error: string | null; status: number }>): Promise<T> {
  const res = await promise;
  if (res.error || res.data == null) {
    throw new Error(res.error || `Request failed (${res.status})`);
  }
  return res.data;
}

export async function fetchRepImprovement(params: {
  userIds?: string[];
  metric?: ImprovementMetricKey;
  window?: HeroChartWindowKey;
}): Promise<RepImprovementResponse> {
  const search = new URLSearchParams();
  if (params.userIds?.length) search.set('user_ids', params.userIds.join(','));
  if (params.metric) search.set('metric', params.metric);
  if (params.window) search.set('window', params.window);
  const q = search.toString();
  return unwrap(api.get<RepImprovementResponse>(`/api/dashboard/rep-improvement${q ? `?${q}` : ''}`));
}

export async function fetchMyRepImprovement(params: {
  metric?: ImprovementMetricKey;
  window?: HeroChartWindowKey;
}): Promise<RepImprovementResponse> {
  const search = new URLSearchParams();
  if (params.metric) search.set('metric', params.metric);
  if (params.window) search.set('window', params.window);
  const q = search.toString();
  return unwrap(api.get<RepImprovementResponse>(`/api/dashboard/rep-improvement/me${q ? `?${q}` : ''}`));
}

export async function fetchHeroChart(params: {
  metrics?: string[];
  window?: HeroChartWindowKey;
  customStart?: string;
  customEnd?: string;
}): Promise<HeroChartResponse> {
  const search = new URLSearchParams();
  if (params.metrics?.length) search.set('metrics', params.metrics.join(','));
  if (params.window) search.set('window', params.window);
  if (params.customStart) search.set('custom_start', params.customStart);
  if (params.customEnd) search.set('custom_end', params.customEnd);
  const q = search.toString();
  return unwrap(api.get<HeroChartResponse>(`/api/dashboard/hero-chart${q ? `?${q}` : ''}`));
}

export async function fetchChartPreference(): Promise<ChartPreference> {
  return unwrap(api.get<ChartPreference>('/api/dashboard/chart-preference'));
}

export async function saveChartPreference(body: {
  selected_metrics: HeroChartMetricKey[] | string[];
  time_window: HeroChartWindowKey;
  custom_window_start?: string | null;
  custom_window_end?: string | null;
}): Promise<ChartPreference> {
  return unwrap(api.put<ChartPreference>('/api/dashboard/chart-preference', body));
}
