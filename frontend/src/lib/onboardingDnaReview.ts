import { api } from '@/lib/api/authFetch';
import { TEAM_ONBOARDING_STEP10_PATH } from '@/lib/auth/dnaReviewPending';
import { useAuthStore, type UserRole } from '@/store/authStore';

export type AcknowledgeDnaReviewResponse = {
  success: boolean;
  onboarding_completed: boolean;
  redirect_to: string;
};

function applyDnaReviewConfirmedClientProfile(data: AcknowledgeDnaReviewResponse) {
  if (!data.onboarding_completed) return;
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const prevOd =
    cur.onboarding_data && typeof cur.onboarding_data === 'object' && !Array.isArray(cur.onboarding_data)
      ? cur.onboarding_data
      : {};
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_completed: true,
      onboarding_data: { ...prevOd, dna_review_pending: false },
    },
    role: (cur.role ?? 'admin') as UserRole,
  });
}

export async function acknowledgeDnaReview(): Promise<AcknowledgeDnaReviewResponse> {
  const { data, error } = await api.post<AcknowledgeDnaReviewResponse>(
    '/api/onboarding/acknowledge-dna-review',
    {},
  );
  if (error) throw new Error(error);
  if (!data?.success) throw new Error('Could not confirm DNA review');

  applyDnaReviewConfirmedClientProfile(data);
  await useAuthStore.getState().fetchProfile();
  const profile = useAuthStore.getState().profile;
  if (data.onboarding_completed && profile && !profile.onboarding_completed) {
    applyDnaReviewConfirmedClientProfile(data);
  }

  return data;
}

export function teamOnboardingStep10Path(
  data?: AcknowledgeDnaReviewResponse | null,
  fallback?: string,
): string {
  const hint = data?.redirect_to?.trim();
  if (hint?.startsWith('/') && !hint.startsWith('//')) return hint;
  return fallback ?? TEAM_ONBOARDING_STEP10_PATH;
}
