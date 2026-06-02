const STORAGE_KEY = 'sn_company_dna_resume_strip_dismissed_at';
/** Hide the strip for this many days after the user dismisses it. */
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export function isCompanyDnaResumeStripDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const at = Number.parseInt(raw, 10);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < DISMISS_MS;
  } catch {
    return false;
  }
}

export function dismissCompanyDnaResumeStrip(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    /* private mode */
  }
}

export function clearCompanyDnaResumeStripDismiss(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
