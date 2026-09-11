import { api } from '@/lib/api/authFetch';

export type UserRole = 'owner' | 'admin' | 'salesrep';
export type UserStatus = 'active' | 'invited' | 'suspended';
export type StoreStatus = 'active' | 'onboarding' | 'archived';
export type ConnectionStatus = 'connected_healthy' | 'connected_issues' | 'disconnected';
export type DigestFrequency = 'daily' | 'weekly' | 'biweekly';
export type TriggerCategory =
  | 'store_health_change'
  | 'turnover_risk'
  | 'manager_disengagement'
  | 'dna_staleness'
  | 'pending_approvals'
  | 'weekly_digest'
  | 'benchmark_update';

export type UserActivity = {
  timestamp: string;
  action: string;
  detail: string;
};

export type PermissionSummary = {
  can: string[];
  cannot: string[];
};

export type SettingsUser = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole | string;
  assigned_store_ids: string[];
  assigned_store_names: string[];
  status: UserStatus | string;
  last_login_at?: string | null;
  activity_log: UserActivity[];
  permission_summary: PermissionSummary;
  missing_store_assignment: boolean;
  is_inactive_30d: boolean;
  source: string;
  invite_id?: string | null;
};

export type UsersSummary = {
  total: number;
  by_role: Record<string, number>;
  pending_invitations: number;
  inactive_30d: number;
  headline: string;
};

export type StoreRef = { id: string; name: string };

export type UsersTab = {
  summary: UsersSummary;
  users: SettingsUser[];
  stores: StoreRef[];
};

export type SettingsStore = {
  id: string;
  name: string;
  address?: string | null;
  region_id?: string | null;
  region_name?: string | null;
  status: StoreStatus | string;
  assigned_admin_ids: string[];
  assigned_admin_names: string[];
  franchise_tags: string[];
  created_at: string;
  archived_at?: string | null;
  brand?: string | null;
  city?: string | null;
};

export type SettingsRegion = {
  id: string;
  name: string;
  store_count: number;
  store_ids: string[];
};

export type AdminRef = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type StoresTab = {
  stores: SettingsStore[];
  regions: SettingsRegion[];
  available_admins: AdminRef[];
};

export type NotificationChannels = {
  email: boolean;
  in_app: boolean;
  sms: boolean;
};

export type NotificationTrigger = {
  trigger_category: TriggerCategory | string;
  label: string;
  enabled: boolean;
  channels: NotificationChannels;
  frequency?: string | null;
};

export type QuietHours = {
  start: string;
  end: string;
  exempt_high_severity: boolean;
};

export type NotificationGlobal = {
  digest_frequency: DigestFrequency | string;
  quiet_hours: QuietHours;
  master_mute_until?: string | null;
  phone_number?: string | null;
  timezone?: string | null;
};

export type NotificationsTab = {
  triggers: NotificationTrigger[];
  global_settings: NotificationGlobal;
  channel_availability: { email: boolean; in_app: boolean; sms: boolean };
};

export type FieldMapping = {
  sales_nest_field: string;
  crm_field: string;
  is_valid: boolean;
};

export type SyncLogEvent = {
  id: string;
  timestamp: string;
  records_processed: number;
  records_failed: number;
  status: string;
  duration_ms: number;
  failure_reasons: string[];
  detail?: string | null;
};

export type Integration = {
  id: string;
  name: string;
  display_name: string;
  connection_status: ConnectionStatus | string;
  last_sync_at?: string | null;
  last_sync_label: string;
  sync_health_detail?: {
    records_processed: number;
    records_failed: number;
    failure_reasons: string[];
  } | null;
  sync_health_line?: string | null;
  mapping_summary: string;
  field_mappings: FieldMapping[];
  sync_log: SyncLogEvent[];
};

export type IntegrationsTab = {
  integrations: Integration[];
  has_any_connected: boolean;
  empty_cta: string;
};

export type SettingsAdminPayload = {
  group_name: string;
  as_of: string;
  users: UsersTab;
  stores: StoresTab;
  notifications: NotificationsTab;
  integrations: IntegrationsTab;
};

export const ownerSettingsAdminQueryKey = ['owner-settings-admin'] as const;

export async function fetchSettingsAdmin() {
  return api.get<SettingsAdminPayload>('/api/owner/settings-admin');
}

export async function inviteUser(body: {
  email: string;
  role: string;
  store_ids?: string[];
  name?: string;
}) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/users/invite', body);
}

export async function updateUser(
  userId: string,
  body: {
    role?: string;
    store_ids?: string[];
    phone?: string | null;
    confirmed?: boolean;
  },
) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/users/${encodeURIComponent(userId)}`,
    body,
  );
}

export async function deactivateUser(userId: string, confirmed = true) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/users/${encodeURIComponent(userId)}/deactivate`,
    { confirmed },
  );
}

export async function bulkUsers(body: {
  user_ids: string[];
  action: 'deactivate' | 'reassign_store';
  store_ids?: string[];
  confirmed?: boolean;
}) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/users/bulk', body);
}

export async function resendInvite(userId: string) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/users/${encodeURIComponent(userId)}/resend`,
    {},
  );
}

export async function createStore(body: {
  name: string;
  address?: string;
  region_id?: string;
  region_name?: string;
  admin_ids?: string[];
  franchise_tags?: string[];
}) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/stores', body);
}

export async function updateStore(
  storeId: string,
  body: {
    name?: string;
    address?: string;
    region_id?: string | null;
    franchise_tags?: string[];
    admin_ids?: string[];
    status?: string;
    confirmed?: boolean;
  },
) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/stores/${encodeURIComponent(storeId)}`,
    body,
  );
}

export async function renameRegion(regionId: string, name: string) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/regions/${encodeURIComponent(regionId)}/rename`,
    { name },
  );
}

export async function mergeRegions(body: {
  source_region_id: string;
  target_region_id: string;
  confirmed?: boolean;
}) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/regions/merge', body);
}

export async function updateNotifications(body: {
  triggers?: NotificationTrigger[];
  global_settings?: NotificationGlobal;
}) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/notifications', body);
}

export async function connectIntegration(name: string) {
  return api.post<SettingsAdminPayload>('/api/owner/settings-admin/integrations/connect', {
    name,
  });
}

export async function disconnectIntegration(integrationId: string, confirmed = true) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/integrations/${encodeURIComponent(integrationId)}/disconnect`,
    { confirmed },
  );
}

export async function updateMappings(integrationId: string, field_mappings: FieldMapping[]) {
  return api.post<SettingsAdminPayload>(
    `/api/owner/settings-admin/integrations/${encodeURIComponent(integrationId)}/mappings`,
    { field_mappings },
  );
}
