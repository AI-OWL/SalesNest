import { supabase } from '@/lib/supabase';
import type { SellingToOption } from '@/types/onboarding';

export async function completeOnboarding(payload: {
  organization_name: string;
  industry: string;
  what_they_sell: string;
  selling_to: SellingToOption;
}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (!token) {
    throw new Error('No access token');
  }

  console.log('ACCESS TOKEN:', token);
  console.log('TOKEN PARTS:', token.split('.'));

  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/onboarding/complete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`, // ✅ correct
      },
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || 'Failed onboarding');
  }

  return res.json();
}
