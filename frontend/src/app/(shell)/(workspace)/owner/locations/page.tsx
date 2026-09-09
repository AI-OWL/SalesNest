'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Legacy branch catalog route — Portfolio Overview is the owner home. */
export default function OwnerLocationsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/owner');
  }, [router]);

  return null;
}
