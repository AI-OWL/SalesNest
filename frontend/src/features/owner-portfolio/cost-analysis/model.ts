import type { CostAnalysisApi } from '@/features/owner-portfolio/api';

export type CostAnalysisModel = CostAnalysisApi;

/** Percent of an allowance consumed, clamped for bar rendering. */
export function usagePct(used: number, limit: number | null): number | null {
  if (limit == null || limit <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((used / limit) * 100)));
}

export function seatTone(pct: number | null): 'green' | 'amber' | 'red' {
  if (pct == null) return 'green';
  if (pct >= 90) return 'red';
  if (pct >= 70) return 'amber';
  return 'green';
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function formatDate(value: string | null): string {
  if (!value) return '0';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '0';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Short line under the Minutes used KPI (not the full API period sentence). */
export function minutesKpiCaption(model: CostAnalysisModel): string {
  const pct = usagePct(model.minutes.used, model.minutes.limit);
  if (pct != null) return `${pct}% of plan`;
  const label = model.periodLabel.trim();
  if (/current billing period/i.test(label)) return 'This billing period';
  const trailing = label.match(/trailing\s+(\d+)\s+days/i);
  if (trailing) return `Last ${trailing[1]} days`;
  if (label.length <= 24) return label;
  return `${label.slice(0, 22).trimEnd()}…`;
}

/** Total consumption across every metered surface, for the headline tile. */
export function totalMeteredMinutes(model: CostAnalysisModel): number {
  return (
    Math.round((model.practiceMinutes + model.callMinutes + model.learningMinutes) * 10) / 10
  );
}
