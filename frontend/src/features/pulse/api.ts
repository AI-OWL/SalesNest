import { api, type AuthFetchResult } from '@/lib/api/authFetch';

export type PulseItem = {
  id: string;
  headline: string;
  summary: string;
  category: string;
  category_label: string;
  source_url?: string | null;
  source_name?: string | null;
  source_label: string;
  at: string;
};

export type PulseList = {
  configured: boolean;
  items: PulseItem[];
};

async function unwrap<T>(pending: Promise<AuthFetchResult<T>> | AuthFetchResult<T>): Promise<T> {
  const result = await pending;
  if (result.error || result.data == null) {
    throw new Error(result.error || 'The floor did not answer.');
  }
  return result.data;
}

export function industryPulse() {
  return unwrap(api.get<PulseList>('/api/pulse/industry'));
}

export function storePulse() {
  return unwrap(api.get<PulseList>('/api/pulse/store'));
}

export function expandIndustry(itemId: string) {
  return unwrap(api.get<PulseItem>(`/api/pulse/industry/${itemId}/expand`));
}

export function expandStore(itemId: string) {
  return unwrap(api.get<PulseItem>(`/api/pulse/store/${itemId}/expand`));
}
