'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function LegacyInvitePageRedirect() {
  const params = useParams();
  const router = useRouter();
  const token = typeof params.token === 'string' ? params.token : '';

  useEffect(() => {
    if (!token) {
      router.replace('/auth/login');
      return;
    }
    router.replace(`/invite/${encodeURIComponent(token)}`);
  }, [router, token]);

  return null;
}
