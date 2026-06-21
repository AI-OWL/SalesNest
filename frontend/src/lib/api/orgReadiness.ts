import { authFetch } from '@/lib/api/authFetch';

/** Org training-readiness for the rep access gate (see backend `/api/hatch/learn/org-readiness`). */
export interface OrgTrainingReadiness {
  dna_pct: number;
  has_published_course: boolean;
  published_course_count: number;
  ready: boolean;
  /** True only when a non-admin should be held out of the app. */
  blocked: boolean;
  is_admin: boolean;
  thresholds: { dna_pct_min: number };
}

/**
 * Fetch org training readiness. Returns null on any error so callers can FAIL OPEN
 * (never lock a rep out because the check failed).
 */
export async function fetchOrgTrainingReadiness(): Promise<OrgTrainingReadiness | null> {
  const res = await authFetch<OrgTrainingReadiness>('/api/hatch/learn/org-readiness');
  if (res.error || !res.data) return null;
  return res.data;
}
