'use client';

import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

export type CompleteOnboardingPayload = {
  organization_name: string;
  industry: string;
  what_they_sell: string;
  selling_to: 'businesses' | 'consumers' | 'employees' | 'mixed';
};

export async function completeOnboarding(
  payload: CompleteOnboardingPayload
) {
  // Always fetch session at call time (never top-level)
  const { data: sessionData, error } = await supabase.auth.getSession();

  if (error) {
    throw new Error('Failed to read auth session');
  }

  const token = sessionData.session?.access_token;
  const userId = sessionData.session?.user?.id;

  if (!token || !userId) {
    throw new Error('Not authenticated');
  }

  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/onboarding/complete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    let message = 'Failed to complete onboarding';
    try {
      const err = await res.json();
      message = err.detail || err.message || message;
    } catch {}
    throw new Error(message);
  }


  const { fetchProfile } = useAuthStore.getState();
  await fetchProfile();

  return res.json();
}