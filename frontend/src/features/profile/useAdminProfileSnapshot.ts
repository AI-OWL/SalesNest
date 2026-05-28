'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';
import { fetchHatchCoursesForLibrary, filterCatalogLibraryCourses } from '@/lib/library/hatchCoursesForLibrary';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';

type TeamMemberRow = {
  id: string;
  role: string;
  status?: string;
};

export type AdminProfileSnapshot = {
  teamSize: number;
  repCount: number;
  pendingInvites: number;
  crmConnected: number;
  catalogCourses: number;
  onboardingComplete: boolean;
};

export function useAdminProfileSnapshot() {
  const { user, profile, getToken } = useAuthStore();
  const { connections, fetchConnections, fetchProviders } = useCRMStore();

  const [snapshot, setSnapshot] = useState<AdminProfileSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setSnapshot(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getToken();
      const [membersRes, invitesRes, courses] = await Promise.all([
        api.get<{ members: TeamMemberRow[] }>('/api/settings/team/members'),
        api.get<{ invitations: { status?: string }[] }>('/api/invitations/list'),
        fetchHatchCoursesForLibrary().catch(() => []),
      ]);

      if (token) {
        await Promise.all([fetchProviders(token), fetchConnections(token)]);
      }

      const members = membersRes.data?.members ?? [];
      const invitations = invitesRes.data?.invitations ?? [];
      const catalogCourses = filterCatalogLibraryCourses(courses).length;
      const repCount = members.filter((m) => {
        const r = (m.role || '').toLowerCase();
        return r === 'salesrep' || r === 'rep';
      }).length;
      const pendingInvites = invitations.filter((i) => i.status === 'pending').length;
      const crmConnected = useCRMStore
        .getState()
        .connections.filter((c) => c.status === 'connected' || c.status === 'syncing').length;

      setSnapshot({
        teamSize: members.length,
        repCount,
        pendingInvites,
        crmConnected,
        catalogCourses,
        onboardingComplete: Boolean(profile?.onboarding_completed),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workspace summary');
      setSnapshot(null);
    } finally {
      setLoading(false);
    }
  }, [user, profile?.onboarding_completed, getToken, fetchProviders, fetchConnections]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { snapshot, loading, error, refresh, connections };
}
