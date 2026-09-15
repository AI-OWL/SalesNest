import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';

type SeenResponse = {
  ok?: boolean;
  profile?: Record<string, unknown> | null;
};

/** Persist first-join tour on the profile so it never auto-opens again on another device. */
export async function persistAppTourSeenOnServer(): Promise<void> {
  try {
    const res = await api.post<SeenResponse>('/api/auth/me/app-tour-seen');
    const next = res.data?.profile;
    if (!next || typeof next !== 'object') {
      const current = useAuthStore.getState().profile;
      if (current && typeof current === 'object') {
        const od =
          current.onboarding_data && typeof current.onboarding_data === 'object'
            ? { ...(current.onboarding_data as Record<string, unknown>) }
            : {};
        useAuthStore.setState({
          profile: { ...current, app_tour_seen: true, onboarding_data: { ...od, app_tour_seen: true } },
        });
      }
      return;
    }
    useAuthStore.setState({ profile: next });
  } catch {
    /* localStorage already covers this browser */
  }
}
