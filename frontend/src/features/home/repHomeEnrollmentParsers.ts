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
  return (res.data ?? []).filter(
    (e) => typeof e.enrollment_id === 'string' && e.enrollment_id.trim().length > 0,
  );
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
