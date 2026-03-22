/**
 * Settings API Client
 * Uses existing authFetch pattern (api.get/post/patch/delete)
 */

import { api } from '@/lib/api/authFetch';

// ── Types ───────────────────────────────────────────────────────────────────

export interface UserProfile {
  id: string;
  email?: string;
  full_name?: string;
  role: string;
  account_type?: string;
  organization_id?: string;
  onboarding_completed: boolean;
  settings?: Record<string, unknown>;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  job_title?: string;
  phone?: string;
  timezone?: string;
  language?: string;
}

export interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: string;
  status: string;
  joined_at?: string;
  is_current_user: boolean;
}

export interface NotificationPreferences {
  mute_all: boolean;
  frequency: string;
  [key: string]: boolean | string | { push: boolean; email: boolean };
}

// ── Profile ─────────────────────────────────────────────────────────────────

export const getProfile = () => api.get<UserProfile>('/api/settings/profile');
export const updateProfile = (payload: ProfileUpdatePayload) =>
  api.patch('/api/settings/profile', payload);

// ── Team ────────────────────────────────────────────────────────────────────

export const getTeamMembers = () =>
  api.get<{ members: TeamMember[] }>('/api/settings/team/members');

export const updateMemberRole = (memberId: string, role: string) =>
  api.patch(`/api/settings/team/members/${memberId}/role`, { role });

export const removeMember = (memberId: string) =>
  api.delete(`/api/settings/team/members/${memberId}`);

// ── Notification Preferences ─────────────────────────────────────────────────

export const getNotificationPreferences = () =>
  api.get<{ preferences: NotificationPreferences }>('/api/notifications/preferences');

export const updateNotificationPreferences = (preferences: Partial<NotificationPreferences>) =>
  api.patch('/api/notifications/preferences', { preferences });

// ── Appearance ────────────────────────────────────────────────────────────────

export const getAppearance = () =>
  api.get<{ appearance: Record<string, unknown> }>('/api/settings/appearance');

export const updateAppearance = (appearance: Record<string, unknown>) =>
  api.patch('/api/settings/appearance', appearance);

// ── Assistant ─────────────────────────────────────────────────────────────────

export const getAssistantSettings = () =>
  api.get<{ assistant: Record<string, unknown> }>('/api/settings/assistant');

export const updateAssistantSettings = (assistant: Record<string, unknown>) =>
  api.patch('/api/settings/assistant', assistant);
