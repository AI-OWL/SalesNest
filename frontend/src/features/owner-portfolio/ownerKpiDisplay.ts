/** Owner KPI tiles and drawer hero values when count-style data is missing. */
export const OWNER_KPI_ZERO = '0';

/** Owner KPI tiles and drawer hero values when percent-style data is missing. */
export const OWNER_KPI_ZERO_PCT = '0%';

/** @deprecated Prefer OWNER_KPI_ZERO or OWNER_KPI_ZERO_PCT for clarity. */
export const OWNER_EMPTY = OWNER_KPI_ZERO;

/** Table cells only when a value is missing. */
export const OWNER_TABLE_EMPTY = '—';

/** Shown on KPI tiles while data is loading. */
export const OWNER_KPI_LOADING = OWNER_KPI_ZERO;

export function ownerKpiCount(loading: boolean, count: number): string {
  if (loading) return OWNER_KPI_LOADING;
  return String(count);
}

export function ownerKpiPct(loading: boolean, pct: number, hasDenominator: boolean): string {
  if (loading) return OWNER_KPI_LOADING;
  if (!hasDenominator) return OWNER_KPI_ZERO_PCT;
  return `${pct}%`;
}

export function ownerStatEmpty(value: string | null | undefined): boolean {
  if (value == null || value === '') return true;
  const s = String(value).trim();
  return s === OWNER_TABLE_EMPTY || s === '–' || s === '-' || s === 'n/a';
}

/** Format optional metric cells outside tables (replaces legacy em dash empty state). */
export function ownerMetricValue(
  value: string | number | null | undefined,
  format?: (n: number) => string,
): string {
  if (value == null || value === '') return OWNER_KPI_ZERO;
  if (typeof value === 'number') {
    if (format) return format(value);
    return String(value);
  }
  const s = String(value).trim();
  if (ownerStatEmpty(s)) return OWNER_KPI_ZERO;
  return s;
}
