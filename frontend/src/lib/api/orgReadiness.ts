import { authFetch } from '@/lib/api/authFetch';

/** Org training-readiness snapshot (see backend `/api/hatch/learn/org-readiness`). */
export interface OrgTrainingReadiness {
  dna_pct: number;
  has_published_course: boolean;
  published_course_count: number;
  ready: boolean;
  /** Legacy field — always false; reps are never blocked from the app. */
  blocked: boolean;
  is_admin: boolean;
  thresholds: { dna_pct_min: number };
}

/**
 * Fetch org training readiness for setup dashboards. Returns null on any error.
 */
export async function fetchOrgTrainingReadiness(): Promise<OrgTrainingReadiness | null> {
  const res = await authFetch<OrgTrainingReadiness>('/api/hatch/learn/org-readiness');
  if (res.error || !res.data) return null;
  return res.data;
}
