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
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';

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
      <OwnerPageHeader
        className="mb-6"
        eyebrow="Get started"
        title="Add your first branch"
        subtitle="Add your first store to unlock the portfolio."
        branchSwitcher={false}
      />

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
            <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
              I’ll onboard this branch
            </span>
            <span className="mt-1.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Create the branch, then go through document upload and Company Information — the same Sense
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
            <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
              Invite a branch admin
            </span>
            <span className="mt-1.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Skip self-setup. Create the rooftop and invite an admin who will complete onboarding
              in the admin panel for that branch only.
            </span>
          </span>
          <span
            className={cn(
              'mt-1 inline-flex h-9 items-center rounded-xl border border-[color:var(--line2)] px-3.5',
              'text-sn-sm font-semibold text-[color:var(--t1)]',
            )}
          >
            Create & invite admin
          </span>
        </button>
      </div>

      <p className="mt-6 flex items-center gap-2 text-sn-sm text-[color:var(--t3)]">
        <Building2 className="size-3.5" aria-hidden />
        You can always add more stores from Stores in the sidebar.
      </p>

      <AddBranchDialog
        key={defaultInvite ? 'invite' : 'self'}
        open={open}
        onOpenChange={setOpen}
        defaultInvite={defaultInvite}
        onCreated={(id, opts) => {
          if (opts?.setupSelf) {
            router.push(`/onboarding/owner/dna?units=${encodeURIComponent(id)}`);
          } else if (opts?.invited) {
            router.push('/owner/managers');
          } else {
            router.push('/owner/locations');
          }
        }}
      />
    </div>
  );
}
