import { api } from '@/lib/api/authFetch';
import { getCompanyDna } from '@/features/hatch-admin/api';
import type { LabPageData } from '@/lib/types/lab';
import type { Course, CourseSummary } from '@/store/hatchCourseStore';
import { buildLabPageData } from '@/lib/api/labMappers';

const MAX_FULL_COURSES = 14;

export type FetchLabPageDataResult = {
  data: LabPageData | null;
  error: string | null;
};

/**
 * Loads Company Information + all hatch courses (summary), then full course payloads in parallel.
 * Call only from the browser (uses auth session from `api` / Zustand).
 */
export async function fetchLabPageData(): Promise<FetchLabPageDataResult> {
  const [listRes, dnaRes] = await Promise.all([
    api.get<CourseSummary[]>('/api/hatch/courses/list'),
    getCompanyDna(),
  ]);

  if (listRes.error) {
    return { data: null, error: listRes.error };
  }

  const summaries = listRes.data ?? [];
  const prioritized = summaries
    .filter((c) => c.status === 'draft' || c.status === 'published' || c.status === 'archived')
    .slice(0, MAX_FULL_COURSES);

  const detailResults = await Promise.all(
    prioritized.map((s) => api.get<Course>(`/api/hatch/courses/${s.id}`)),
  );

  const courses: Course[] = [];
  for (const r of detailResults) {
    if (r.data) courses.push(r.data);
  }

  const data = buildLabPageData(courses, dnaRes.data ?? null);
  return { data, error: null };
}

/** Alias for older call sites */
export async function fetchLabData(): Promise<LabPageData> {
  const r = await fetchLabPageData();
  if (r.error || !r.data) {
    throw new Error(r.error || 'Failed to load The Lab');
  }
  return r.data;
}
