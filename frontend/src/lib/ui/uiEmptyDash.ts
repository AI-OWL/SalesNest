const EM_DASH = /^[-–—]$/;

/** True when the value is only an em/en dash or hyphen (missing-data placeholder). */
export function isUiEmDash(value: string | null | undefined): boolean {
  if (value == null) return true;
  const t = value.trim();
  return t.length === 0 || EM_DASH.test(t);
}

/** KPI / metric cells: em dash → 0. */
export function uiMetricPlaceholder(value: string): string {
  return isUiEmDash(value) ? '0' : value;
}

/** Names / labels: em dash → empty (no visible placeholder). */
export function uiTextPlaceholder(value: string): string {
  return isUiEmDash(value) ? '' : value;
}
