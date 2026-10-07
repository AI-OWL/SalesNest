import { platformOpsApi } from '@/features/platform-ops/api/client';
import type {
  BulkInvitePayload,
  BulkInviteResponse,
  ClientFilters,
  ClientsResponse,
  DashboardOverview,
  EngagementOverview,
  GenerationJobsListResponse,
  GenerationOverview,
  InfraCostOverview,
  InfraKpiDetail,
  InfraKpiKey,
  DbTelemetry,
  InvitePersonPayload,
  InvitePersonResponse,
  MeteringOverview,
  NotificationListResponse,
  OrgEngagementListResponse,
  OrgMeteringListResponse,
  PeopleResponse,
  ReliabilityOverview,
  SupportOverview,
  SupportTicketListResponse,
  TeamMember,
  VoiceLeadFilters,
  VoiceLeadListResponse,
} from '@/features/platform-ops/api/types';
import type {
  CommandCenterAlerts,
  CommandCenterDetail,
  CommandCenterOverview,
  CommandCenterStatus,
  DateRangeKey,
} from '@/features/platform-ops/command-center/types';function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const q = search.toString();
  return q ? `?${q}` : '';
}

export function fetchDashboardOverview() {
  return platformOpsApi.get<DashboardOverview>('/dashboard/overview');
}

export function fetchCommandCenterOverview(range: DateRangeKey = '30d') {
  return platformOpsApi.get<CommandCenterOverview>(
    `/command-center/overview${buildQuery({ range })}`,
  );
}

export function fetchCommandCenterStatus() {
  return platformOpsApi.get<CommandCenterStatus>('/command-center/status');
}

export function fetchCommandCenterAlerts() {
  return platformOpsApi.get<CommandCenterAlerts>('/command-center/alerts');
}

export function fetchCommandCenterDetail(
  key: string,
  range: DateRangeKey = '30d',
  opts: { withLlm?: boolean } = {},
) {
  return platformOpsApi.get<CommandCenterDetail>(
    `/command-center/detail/${encodeURIComponent(key)}${buildQuery({
      range,
      with_llm: opts.withLlm ?? false,
    })}`,
  );
}

export function fetchClients(filters: ClientFilters = {}) {
  return platformOpsApi.get<ClientsResponse>(`/clients${buildQuery(filters)}`);
}

export function fetchEngagementOverview() {
  return platformOpsApi.get<EngagementOverview>('/engagement/overview');
}

export function fetchOrgEngagementList(page = 1, limit = 25) {
  return platformOpsApi.get<OrgEngagementListResponse>(
    `/engagement/orgs${buildQuery({ page, limit })}`,
  );
}

export function fetchMeteringOverview() {
  return platformOpsApi.get<MeteringOverview>('/metering/overview');
}

export function fetchOrgMeteringList(page = 1, limit = 25) {
  return platformOpsApi.get<OrgMeteringListResponse>(`/metering/orgs${buildQuery({ page, limit })}`);
}

export function fetchGenerationOverview() {
  return platformOpsApi.get<GenerationOverview>('/generation/overview');
}

export function fetchGenerationJobs(page = 1, limit = 25) {
  return platformOpsApi.get<GenerationJobsListResponse>(
    `/generation/jobs${buildQuery({ page, limit })}`,
  );
}

export function fetchSupportOverview() {
  return platformOpsApi.get<SupportOverview>('/support/overview');
}

export function fetchSupportTickets(page = 1, limit = 25) {
  return platformOpsApi.get<SupportTicketListResponse>(
    `/support/tickets${buildQuery({ page, limit })}`,
  );
}

export function fetchReliabilityOverview() {
  return platformOpsApi.get<ReliabilityOverview>('/reliability/overview');
}

export function fetchPlatformNotifications(limit = 100) {
  return platformOpsApi.get<NotificationListResponse>(`/notifications?limit=${limit}`);
}

export function markPlatformNotificationRead(id: string) {
  return platformOpsApi.post<{ id: string; status: string }>(`/notifications/${id}/read`);
}

export function fetchClientPeople(clientId: string) {
  return platformOpsApi.get<PeopleResponse>(`/clients/${clientId}/people`);
}

export function inviteClientPerson(clientId: string, body: InvitePersonPayload) {
  return platformOpsApi.post<InvitePersonResponse>(`/clients/${clientId}/people/invite`, body);
}

export function inviteClientPeopleBulk(clientId: string, body: BulkInvitePayload) {
  return platformOpsApi.post<BulkInviteResponse>(
    `/clients/${clientId}/people/invite-bulk`,
    body,
  );
}

export function resendClientInvitation(clientId: string, inviteId: string) {
  return platformOpsApi.post<InvitePersonResponse>(
    `/clients/${clientId}/people/invitations/${inviteId}/resend`,
  );
}

export function revokeClientInvitation(clientId: string, inviteId: string) {
  return platformOpsApi.post<{ ok: boolean }>(
    `/clients/${clientId}/people/invitations/${inviteId}/revoke`,
  );
}

export function updateClientPersonRole(clientId: string, userId: string, role: string) {
  return platformOpsApi.patch<TeamMember>(`/clients/${clientId}/people/${userId}/role`, {
    role,
  });
}

export function deactivateClientPerson(clientId: string, userId: string) {
  return platformOpsApi.post<{ ok: boolean }>(
    `/clients/${clientId}/people/${userId}/deactivate`,
  );
}

export function fetchInfraCostOverview() {
  return platformOpsApi.get<InfraCostOverview>('/infra-cost/overview');
}

export function fetchInfraCostKpiDetail(key: InfraKpiKey) {
  return platformOpsApi.get<InfraKpiDetail>(`/infra-cost/kpis/${key}`);
}

export function fetchInfraCostDbTelemetry() {
  return platformOpsApi.get<DbTelemetry>('/infra-cost/db');
}

export function fetchVoiceLeads(filters: VoiceLeadFilters = {}) {
  return platformOpsApi.get<VoiceLeadListResponse>(`/voice-leads${buildQuery(filters)}`);
}
