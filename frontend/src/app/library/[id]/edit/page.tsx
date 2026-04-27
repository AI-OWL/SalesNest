'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function LibraryModuleEditRedirectPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';

  useEffect(() => {
    if (!id) return;
    router.replace(`/hatch/admin/course/modules/${id}`);
  }, [id, router]);

  return (
    <div className="sn-module-library flex flex-1 items-center justify-center p-8" style={{ background: 'var(--ml-bg)', color: 'var(--ml-t3)' }}>
      <p className="text-sm">Opening editor…</p>
    </div>
  );
}
