import type { ForecastPoint } from '@/lib/analytics/forecastSeries';
import type { AnalyticsAccent } from '@/components/analytics/analyticsAccent';

export type BreakdownPerson = {
  id: string;
  name: string;
  detail: string;
  href?: string;
};

export type BreakdownSegment = {
  label: string;
  value: number;
  max?: number;
  detail?: string;
  color?: string;
};

/** Five-part drill-down: comparison, names, actions, bottleneck, impact. */
export type NumberBreakdown = {
  title: string;
  accent: AnalyticsAccent;
  headline: string;
  comparison: string;
  outlook: ForecastPoint[];
  outlookUnit: string;
  people: BreakdownPerson[];
  actions: { label: string; href: string }[];
  bottleneck: string | null;
  impact: string | null;
  segments: BreakdownSegment[];
};
