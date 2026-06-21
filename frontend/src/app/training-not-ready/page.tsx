'use client';

import { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

function TrainingNotReadyContent() {
  const { user, signOut } = useAuthStore();
  const [signingOut, setSigningOut] = useState(false);

  const firstName =
    (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'there';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[color:var(--bg,#0b0b0d)] px-5 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[color:var(--line,rgba(255,255,255,0.08))] bg-[color:var(--s1,#141416)] p-7 text-center shadow-[0_24px_70px_rgba(0,0,0,0.35)] sm:p-9">
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-xl bg-[color:var(--blue,#4f8ef7)]/12 text-[color:var(--blue,#4f8ef7)]">
          <ShieldCheck className="size-6" aria-hidden />
        </div>
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[color:var(--t1,#f2f2f7)]">
          Your training isn&apos;t ready yet
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[color:var(--t2,#a7a7b2)]">
          Hi {firstName} — your team&apos;s training is still being set up. Once your admin finishes
          preparing your company&apos;s lessons, you&apos;ll get access here. We&apos;ll email you when
          it&apos;s ready.
        </p>
        <div className="mt-7 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-[color:var(--blue,#4f8ef7)] px-5 text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            Check again
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut('/auth/login');
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[color:var(--line,rgba(255,255,255,0.12))] px-5 text-[14px] font-medium text-[color:var(--t2,#a7a7b2)] transition-colors hover:text-[color:var(--t1,#f2f2f7)] disabled:opacity-60"
          >
            {signingOut ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Sign out
          </button>
        </div>
      </div>
    </main>
  );
}

export default function TrainingNotReadyPage() {
  return (
    <ProtectedRoute>
      <TrainingNotReadyContent />
    </ProtectedRoute>
  );
}
