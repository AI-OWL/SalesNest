'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function OpenHouseListingLayout() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/open-house');
  }, [router]);
  return null;
}
