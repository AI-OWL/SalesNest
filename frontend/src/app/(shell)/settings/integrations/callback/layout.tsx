'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** Sign-ins started from the knowledge base (state prefix set in admin_portal/connectors.py) return there. */
export default function CallbackLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const provider = (usePathname() ?? '').split('/').pop() ?? '';
  const [mine, setMine] = useState<boolean | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const state = q.get('state') ?? '';
    const ours = state.startsWith('kb_');
    setMine(ours);
    if (!ours) return;
    const code = q.get('code');
    const next = new URLSearchParams({ kb_app: provider });
    if (code && !q.get('error')) {
      next.set('kb_code', code);
      next.set('kb_state', state);
    } else next.set('kb_error', q.get('error') ?? 'missing_code');
    router.replace(`/admin/knowledge?${next}`);
  }, [router, provider]);

  if (mine === false) return <>{children}</>;
  return (
    <div role="status" className="flex min-h-screen items-center justify-center text-[color:var(--t2)]">
      {mine ? 'Finishing connection…' : null}
    </div>
  );
}
