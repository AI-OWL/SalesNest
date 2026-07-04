'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function CurriculumPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/hatch/admin/course/create');
  }, [router]);

  return null;
}
