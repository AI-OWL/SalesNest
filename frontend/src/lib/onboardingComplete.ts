import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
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
}

export async function completeTeamOnboarding(payload: CompleteTeamPayload) {
  const { data, error } = await api.post<{
    success: boolean;
    onboarding_completed: boolean;
    organization_id: string;
    redirect_to: string;
  }>('/api/onboarding/complete-team', payload);

  if (error) throw new Error(error);

  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();

  return data;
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
