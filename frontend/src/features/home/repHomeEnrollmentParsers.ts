import type {
  HatchEnrollmentListItem,
  ProgressOverview,
} from '@/features/hatch-learning/api';

export function parseEnrollmentsList(res: {
  status: number;
  error: string | null;
  data: HatchEnrollmentListItem[] | null;
}): HatchEnrollmentListItem[] {
  if (res.error) throw new Error(res.error);
  return (res.data ?? [])
    .map((e) => {
      const raw = typeof e.enrollment_id === 'string' ? e.enrollment_id.trim() : '';
      const enrollment_id = raw.split('?')[0]?.split('#')[0]?.trim() ?? '';
      return enrollment_id ? { ...e, enrollment_id } : null;
    })
    .filter((e): e is HatchEnrollmentListItem => e !== null);
}

export function parseLearnProgress(res: {
  status: number;
  error: string | null;
  data: ProgressOverview | null;
}): ProgressOverview | null {
  if (res.status === 404) return null;
  if (res.error && /no active enrollment/i.test(res.error)) return null;
  if (res.error) throw new Error(res.error);
  return res.data;
}
