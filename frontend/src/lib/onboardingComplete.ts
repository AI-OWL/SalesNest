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
  /** Sales team structure — geography, headcount, roles (JSON) */
  sales_team_block?: Record<string, unknown>;
  /** Block 3 — ICP, personas, pains, objections, triggers (JSON) */
  icp_block?: Record<string, unknown>;
  /** Sales motion, cycle, ACV, scripts (JSON) */
  sales_process_block?: Record<string, unknown>;
  /** Performance culture — top reps, metrics, ramp, stories (JSON) */
  great_looks_block?: Record<string, unknown>;
  /** Voice, values, guardrails (JSON) */
  culture_block?: Record<string, unknown>;
  /** Optional notes captured after final review */
  onboarding_closing_notes?: string;
  /** RAG session id — server copies gap_report onto profile onboarding_data */
  rag_session_id?: string;
  /** Owner store DNA — child dealership id */
  target_organization_id?: string;
}

/** Persisted on profile under onboarding_data.team_onboarding_draft.flow_progress */
export interface TeamOnboardingFlowProgress {
  /** 0 company · 1 team · 2 ICP · 3 products · 4 process · 5 training · 6 comms · 7 AI data · 8 review */
  team_flow_step: number;
  /** Embedded company setup: 0 sources · 1 name · 2 industry · 3 niche · 4 review */
  company_wizard_index?: number;
  company_wizard_schema_version?: number;
  team_structure_wizard_index?: number;
  process_wizard_index?: number;
  /** Products wizard: 0–3 questions, 4 review */
  sell_wizard_index?: number;
  /** Block 3 wizard: 0–5 questions, 6 review */
  icp_wizard_index?: number;
  /** Block 4 wizard */
  great_wizard_index?: number;
  /** Block 5 wizard */
  culture_wizard_index?: number;
}

export interface TeamOnboardingDraftPayload {
  company_identity?: Record<string, unknown>;
  what_you_sell_block?: Record<string, unknown>;
  sales_team_block?: Record<string, unknown>;
  icp_block?: Record<string, unknown>;
  sales_process_block?: Record<string, unknown>;
  great_looks_block?: Record<string, unknown>;
  culture_block?: Record<string, unknown>;
  enrichment?: Record<string, unknown>;
  flow_progress?: TeamOnboardingFlowProgress;
  /** Final-review closing notes — merged onto team_onboarding_draft */
  onboarding_closing_notes?: string;
  /** Simplified team onboarding: single comprehensive doc vs per-topic tabs */
  upload_mode?: 'single' | 'sections';
  /** Highest DNA % reached during onboarding — persisted for workspace display */
  display_dna_pct?: number;
  gap_report?: Record<string, unknown>;
}

/** Persist onboarding DNA % so the admin workspace matches what the user saw in setup. */
export async function syncOnboardingDnaDisplay(opts: {
  dnaPct: number;
  gapReport?: Record<string, unknown> | null;
}): Promise<void> {
  const pct = Math.min(100, Math.max(0, Math.round(opts.dnaPct)));
  await saveTeamOnboardingDraft({
    display_dna_pct: pct,
    ...(opts.gapReport ? { gap_report: opts.gapReport } : {}),
  });
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const prevOd =
    cur.onboarding_data && typeof cur.onboarding_data === 'object' && !Array.isArray(cur.onboarding_data)
      ? cur.onboarding_data
      : {};
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_data: {
        ...prevOd,
        display_dna_pct: pct,
        ...(opts.gapReport ? { gap_report: opts.gapReport } : {}),
      },
    },
  });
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

/** Apply complete-team org setup without marking onboarding complete (step 9 does that). */
function applyTeamSetupClientProfile(data: TeamOnboardingCompleteResponse) {
  if (!data.success) return;
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const adminRole = 'admin' as UserRole;
  const prevOd =
    cur.onboarding_data && typeof cur.onboarding_data === 'object' && !Array.isArray(cur.onboarding_data)
      ? cur.onboarding_data
      : {};
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_completed: false,
      organization_id: data.organization_id || cur.organization_id,
      role: adminRole,
      onboarding_data: { ...prevOd, dna_review_pending: false },
    },
    role: adminRole,
  });
}

function isGatewayTimeout(error: string | null, status: number): boolean {
  return status === 502 || status === 503 || status === 504 || /status 50[234]|timed out/i.test(error || '');
}

async function recoverCompletedTeamSetup(): Promise<TeamOnboardingCompleteResponse | null> {
  await useAuthStore.getState().fetchProfile({ force: true });
  const profile = useAuthStore.getState().profile;
  const orgId = profile?.organization_id ? String(profile.organization_id) : '';
  // New accounts sit on a placeholder org until complete-team creates the real one.
  if (!orgId || orgId === 'a0000000-0000-0000-0000-000000000001') return null;
  return {
    success: true,
    onboarding_completed: Boolean(profile?.onboarding_completed),
    organization_id: orgId,
    redirect_to: `/onboarding/team/review?org=${orgId}`,
  };
}

export async function completeTeamOnboarding(
  payload: CompleteTeamPayload,
): Promise<TeamOnboardingCompleteResponse> {
  let data: TeamOnboardingCompleteResponse | null = null;
  let error: string | null = null;
  let status = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await api.post<TeamOnboardingCompleteResponse>(
      '/api/onboarding/complete-team',
      payload,
      { timeoutMs: 90_000 },
    );
    data = res.data;
    error = res.error;
    status = res.status;
    if (!error && data?.success) break;
    if (!isGatewayTimeout(error, status) || attempt === 2) break;
    // The load balancer can return 504 while the API is still finishing. If the
    // org already exists, continue instead of asking the user to start over.
    const recovered = await recoverCompletedTeamSetup();
    if (recovered) {
      data = recovered;
      error = null;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }

  if (error) throw new Error(error);
  if (!data?.success) throw new Error('complete-team returned no data');

  // Sync org from the API response; dna_review_pending stays false until 8a email (gaps complete).
  applyTeamSetupClientProfile(data);
  await useAuthStore.getState().fetchProfile();
  const profile = useAuthStore.getState().profile;
  if (data.success && profile && !profile.organization_id && data.organization_id) {
    applyTeamSetupClientProfile(data);
  }

  return data;
}

/** Safe next path from complete-team (server hint). */
export function teamCompleteRedirectPath(data: TeamOnboardingCompleteResponse): string {
  if (data.redirect_to && isSafeInternalReturnPath(data.redirect_to)) {
    return data.redirect_to;
  }
  return '/library/create?cohort=new_hire&from=onboarding';
}

/**
 * When redirecting to Company Information after onboarding, append query flags so the
 * dashboard can show a one-shot success toast (deduped via `dna_ts`).
 */
export function withCompanyDnaReadyQuery(path: string): string {
  const trimmed = path.trim();
  if (!trimmed.startsWith('/')) return trimmed;

  let pathname = trimmed;
  let search = '';
  let hash = '';
  const qIdx = trimmed.indexOf('?');
  const hIdx = trimmed.indexOf('#');
  if (qIdx !== -1) {
    pathname = trimmed.slice(0, qIdx);
    if (hIdx !== -1 && hIdx > qIdx) {
      search = trimmed.slice(qIdx + 1, hIdx);
      hash = trimmed.slice(hIdx);
    } else {
      search = trimmed.slice(qIdx + 1);
    }
  } else if (hIdx !== -1) {
    pathname = trimmed.slice(0, hIdx);
    hash = trimmed.slice(hIdx);
  }

  const isCompanyDna =
    pathname === '/companydna' ||
    pathname === '/company-dna' ||
    pathname.startsWith('/companydna/') ||
    pathname.startsWith('/company-dna/');
  if (!isCompanyDna) return trimmed;

  const params = new URLSearchParams(search);
  params.set('dna_ready', '1');
  params.set('dna_ts', String(Date.now()));
  const qs = params.toString();
  return `${pathname}?${qs}${hash}`;
}

export type SkipOnboardingResponse = {
  success: boolean;
  onboarding_completed: boolean;
  organization_id?: string | null;
  role?: string | null;
  redirect_to: string;
};

function applySkipOnboardingClientProfile(data: SkipOnboardingResponse) {
  if (!data.onboarding_completed) return;
  const cur = useAuthStore.getState().profile;
  if (!cur) return;
  const nextRole = (data.role as UserRole | undefined) || cur.role;
  useAuthStore.setState({
    profile: {
      ...cur,
      onboarding_completed: true,
      organization_id: data.organization_id || cur.organization_id,
      role: nextRole,
    },
    role: nextRole,
  });
}

/** Exit onboarding with server defaults; refreshes profile for route guards. */
export async function skipOnboarding(): Promise<SkipOnboardingResponse> {
  const { data, error } = await api.post<SkipOnboardingResponse>(
    '/api/onboarding/skip',
    {},
  );
  if (error) throw new Error(error);
  if (!data?.success) throw new Error('Could not skip onboarding');

  applySkipOnboardingClientProfile(data);
  await useAuthStore.getState().fetchProfile();
  const profile = useAuthStore.getState().profile;
  if (data.onboarding_completed && profile && !profile.onboarding_completed) {
    applySkipOnboardingClientProfile(data);
  }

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
