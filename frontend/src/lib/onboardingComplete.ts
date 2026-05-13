import { api } from '@/lib/api/authFetch';
import { isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';
import { useAuthStore, type UserRole } from '@/store/authStore';
import type {
  OnboardingPath,
  IndividualRoleType,
  ConnectionMethodOption,
  OnboardingStatus,
} from '@/types/onboarding';

export async function selectOnboardingPath(path: OnboardingPath) {
  const { data, error } = await api.post<{ success: boolean; path: string }>(
    '/api/onboarding/select-path',
    { path }
  );
  if (error) throw new Error(error);
  return data;
}

export interface CompleteIndividualPayload {
  role_type: IndividualRoleType;
  industries: string[];
  outreach_types: string[];
  improvement_goals: string[];
  what_selling: string;
  who_you_sell_to: string;
  company_website?: string;
  integrations: string[];
  commitment_accepted: boolean;
}

export async function completeIndividualOnboarding(
  payload: CompleteIndividualPayload
) {
  const { data, error } = await api.post<{
    success: boolean;
    onboarding_completed: boolean;
    redirect_to: string;
  }>('/api/onboarding/complete-individual', payload);

  if (error) throw new Error(error);

  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();

  return data;
}

export interface CompleteTeamPayload {
  organization_name: string;
  industry: string;
  what_selling: string;
  team_size: number;
  lead_acquisition_methods: string[];
  connection_method: ConnectionMethodOption;
  team_comparison_enabled: boolean;
  hatch_enabled: boolean;
  /** Optional; seeds org settings + DNA deep enrichment */
  company_website?: string;
  /** Extended Block 1 identity (stage, markets, URLs, notes) — stored on profile onboarding_data */
  company_identity?: Record<string, unknown>;
  /** Block 2 — product, pricing, cycle, competitors (JSON on profile / org context) */
  what_you_sell_block?: Record<string, unknown>;
  /** Block 3 — ICP, personas, pains, objections, triggers (JSON) */
  icp_block?: Record<string, unknown>;
}

export interface TeamOnboardingDraftPayload {
  company_identity?: Record<string, unknown>;
  what_you_sell_block?: Record<string, unknown>;
  icp_block?: Record<string, unknown>;
  enrichment?: Record<string, unknown>;
}

export async function saveTeamOnboardingDraft(payload: TeamOnboardingDraftPayload): Promise<{ success: boolean }> {
  const { data, error } = await api.post<{ success: boolean }>(
    '/api/onboarding/team/draft',
    payload,
    { timeoutMs: 60_000 },
  );
  if (error) throw new Error(error);
  if (!data?.success) throw new Error('Could not save draft');
  return data;
}

export type TeamOnboardingCompleteResponse = {
  success: boolean;
  onboarding_completed: boolean;
  organization_id: string;
  redirect_to: string;
};

/** Apply complete-team outcome so ProtectedRoute sees onboarding_completed before /me catches up. */
function applyTeamCompleteClientProfile(data: TeamOnboardingCompleteResponse) {
  if (!data.onboarding_completed) return;
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const ownerRole = 'owner' as UserRole;
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_completed: true,
      organization_id: data.organization_id || cur.organization_id,
      role: ownerRole,
    },
    role: ownerRole,
  });
}

export async function completeTeamOnboarding(
  payload: CompleteTeamPayload,
): Promise<TeamOnboardingCompleteResponse> {
  const { data, error } = await api.post<TeamOnboardingCompleteResponse>(
    '/api/onboarding/complete-team',
    payload,
    { timeoutMs: 120_000 },
  );

  if (error) throw new Error(error);
  if (!data?.success) throw new Error('complete-team returned no data');

  // Must await: ProtectedRoute sends users to /onboarding when profile.onboarding_completed is false.
  // Sync from the API response first (avoids race where /me or /onboarding/status lags the commit).
  applyTeamCompleteClientProfile(data);
  await useAuthStore.getState().fetchProfile();
  const profile = useAuthStore.getState().profile;
  if (data.onboarding_completed && profile && !profile.onboarding_completed) {
    applyTeamCompleteClientProfile(data);
  }

  return data;
}

/** Safe next path from complete-team (server hint). */
export function teamCompleteRedirectPath(data: TeamOnboardingCompleteResponse): string {
  if (data.redirect_to && isSafeInternalReturnPath(data.redirect_to)) {
    return data.redirect_to;
  }
  return '/hatch/dashboard';
}

export async function getOnboardingStatus() {
  const { data, error } = await api.get<OnboardingStatus>(
    '/api/onboarding/status'
  );
  if (error) throw new Error(error);
  return data;
}

// Legacy function kept for backward compatibility
export type CompleteOnboardingPayload = {
  organization_name: string;
  industry: string;
  what_they_sell: string;
  selling_to: 'businesses' | 'consumers' | 'employees' | 'mixed';
};

export async function completeOnboarding(payload: CompleteOnboardingPayload) {
  const { data, error } = await api.post<{ success: boolean }>(
    '/api/onboarding/complete',
    payload
  );

  if (error) throw new Error(error);

  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();

  return data;
}
