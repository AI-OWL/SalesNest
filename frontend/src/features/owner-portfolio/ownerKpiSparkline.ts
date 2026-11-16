/**
 * Default sparkline / meter for owner KPI tiles — matches admin overview cards
 * (animated trend line or progress meter when explicit series is missing).
 */

export type OwnerKpiChartInput = {
  value: string;
  delta?: number | null;
  invertDelta?: boolean;
  trend?: number[];
  progress?: number;
};

export function parseOwnerKpiNumeric(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '—' || trimmed === '-' || trimmed === '–') return null;
  const pct = /^([\d.,]+)\s*%$/.exec(trimmed);
  if (pct) {
    const n = Number.parseFloat(pct[1]!.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const match = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/.exec(trimmed);
  if (!match?.[2]) return null;
  const n = Number.parseFloat(match[2].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function enrichOwnerKpiChart(input: OwnerKpiChartInput): {
  trend?: number[];
  progress?: number;
} {
  const explicitTrend = (input.trend ?? []).filter((v) => Number.isFinite(v));
  if (explicitTrend.length >= 2) return { trend: explicitTrend };

  if (input.progress != null && Number.isFinite(input.progress)) {
    return { progress: Math.min(100, Math.max(0, input.progress)) };
  }

  const trimmed = input.value.trim();
  const current = parseOwnerKpiNumeric(input.value);
  if (trimmed.endsWith('%') && current != null) {
    return { progress: Math.min(100, Math.max(0, current)) };
  }

  if (current == null) return { trend: [0, 0] };

  if (input.delta != null && Number.isFinite(input.delta)) {
    const prior = input.invertDelta ? current + input.delta : current - input.delta;
    return { trend: [Math.max(0, prior), Math.max(0, current)] };
  }

  if (current === 0) return { trend: [0, 0] };
  return { trend: [Math.max(0, Math.round(current * 0.65)), current] };
}