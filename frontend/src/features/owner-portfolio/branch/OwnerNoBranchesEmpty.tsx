'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Dna, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { AddBranchDialog } from '@/features/owner-portfolio/AddBranchDialog';

/**
 * Portfolio empty state when the owner group has no child dealerships yet.
 */
export function OwnerNoBranchesEmpty({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [defaultInvite, setDefaultInvite] = useState(false);

  function openDialog(invite: boolean) {
    setDefaultInvite(invite);
    setOpen(true);
  }

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, className)}>
      <header className="mb-6">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
          Owner · Get started
        </p>
        <h1 className="text-[28px] font-bold leading-[1.06] tracking-[-0.04em] text-[color:var(--t1)]">
          Add your first branch
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[color:var(--t2)]">
          Portfolio Overview will light up once you have at least one rooftop. You can run the same
          onboarding admins use (file upload → DNA), or invite a branch admin to finish it for you.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => openDialog(false)}
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-[color:var(--blue)]/45',
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-[10px] bg-[color:var(--bt)] text-[color:var(--blue)]">
            <Dna className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-[15px] font-semibold text-[color:var(--t1)]">
              I’ll onboard this branch
            </span>
            <span className="mt-1.5 block text-[13px] leading-relaxed text-[color:var(--t2)]">
              Create the branch, then go through document upload and Company DNA — the same Sense
              onboarding path store admins use.
            </span>
          </span>
          <span className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-1')}>Create & start onboarding</span>
        </button>

        <button
          type="button"
          onClick={() => openDialog(true)}
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-[color:var(--blue)]/45',
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-[10px] bg-[color:var(--s4)] text-[color:var(--t1)]">
            <UserPlus className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-[15px] font-semibold text-[color:var(--t1)]">
              Invite a branch admin
            </span>
            <span className="mt-1.5 block text-[13px] leading-relaxed text-[color:var(--t2)]">
              Skip self-setup. Create the rooftop and invite an admin who will complete onboarding
              in the admin panel for that branch only.
            </span>
          </span>
          <span
            className={cn(
              'mt-1 inline-flex h-9 items-center rounded-xl border border-[color:var(--line2)] px-3.5',
              'text-[13px] font-semibold text-[color:var(--t1)]',
            )}
          >
            Create & invite admin
          </span>
        </button>
      </div>

      <p className="mt-6 flex items-center gap-2 text-[13px] text-[color:var(--t3)]">
        <Building2 className="size-3.5" aria-hidden />
        You can always add more branches from the switcher in the top-right.
      </p>

      <AddBranchDialog
        key={defaultInvite ? 'invite' : 'self'}
        open={open}
        onOpenChange={setOpen}
        defaultInvite={defaultInvite}
        onCreated={(id, opts) => {
          if (opts?.invited) {
            router.push('/owner/managers');
          } else {
            router.push(`/owner/locations/setup?unit=${encodeURIComponent(id)}`);
          }
        }}
      />
    </div>
  );
}
