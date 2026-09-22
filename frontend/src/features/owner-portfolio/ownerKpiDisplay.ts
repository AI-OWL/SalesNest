/** Owner KPI tiles: never show fake zeros while loading or when there is no data. */
export const OWNER_KPI_LOADING = '—';

export function ownerKpiCount(loading: boolean, count: number): string {
  if (loading) return OWNER_KPI_LOADING;
  return String(count);
}

export function ownerKpiPct(loading: boolean, pct: number, hasDenominator: boolean): string {
  if (loading) return OWNER_KPI_LOADING;
  if (!hasDenominator) return '—';
  return `${pct}%`;
}
