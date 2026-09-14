import { api } from '@/lib/api/authFetch';
import { TEAM_ONBOARDING_STEP10_PATH } from '@/lib/auth/dnaReviewPending';
import { useAuthStore, type UserRole } from '@/store/authStore';

export type AcknowledgeDnaReviewResponse = {
  success: boolean;
  onboarding_completed: boolean;
  redirect_to: string;
};

/**
 * Force the client profile to the "onboarding complete, review not pending" state.
 * This is the source of truth for the route guards (`profileNeedsDnaReview` /
 * `onboarding_completed`), so we always re-apply it after any profile refresh to
 * avoid a stale read bouncing the user back into the review step.
 */
function applyDnaReviewConfirmedClientProfile(displayDnaPct?: number) {
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const prevOd =
    cur.onboarding_data && typeof cur.onboarding_data === 'object' && !Array.isArray(cur.onboarding_data)
      ? cur.onboarding_data
      : {};
  const pct =
    typeof displayDnaPct === 'number' && Number.isFinite(displayDnaPct)
      ? Math.min(100, Math.max(0, Math.round(displayDnaPct)))
      : undefined;
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_completed: true,
      onboarding_data: {
        ...prevOd,
        dna_review_pending: false,
        ...(pct != null
          ? {
              display_dna_pct: Math.max(
                pct,
                Math.round(Number((prevOd as { display_dna_pct?: number }).display_dna_pct) || 0),
              ),
            }
          : {}),
      },
    },
    role: (cur.role ?? 'admin') as UserRole,
  });
}

/** Client-side completion patch — use after acknowledge or before dashboard navigation. */
export function markOnboardingCompleteClientProfile(displayDnaPct?: number) {
  applyDnaReviewConfirmedClientProfile(displayDnaPct);
}

export async function acknowledgeDnaReview(opts?: {
  dnaPct?: number;
  targetOrganizationId?: string;
  copyToOrganizationIds?: string[];
}): Promise<AcknowledgeDnaReviewResponse> {
  const dnaPct =
    typeof opts?.dnaPct === 'number' && Number.isFinite(opts.dnaPct)
      ? Math.min(100, Math.max(0, Math.round(opts.dnaPct)))
      : undefined;
  const body: Record<string, unknown> = {};
  if (dnaPct != null) body.dna_pct = dnaPct;
  if (opts?.targetOrganizationId) body.target_organization_id = opts.targetOrganizationId;
  if (opts?.copyToOrganizationIds?.length) {
    body.copy_to_organization_ids = opts.copyToOrganizationIds;
  }
  const { data, error } = await api.post<AcknowledgeDnaReviewResponse>(
    '/api/onboarding/acknowledge-dna-review',
    body,
  );
  if (error) throw new Error(error);
  if (!data?.success) throw new Error('Could not confirm DNA review');

  applyDnaReviewConfirmedClientProfile(dnaPct);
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
