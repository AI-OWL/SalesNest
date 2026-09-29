'use client';

import { Building2, Plus, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';

export function BranchEmptyState({
  onAddBranch,
  onInviteAdmin,
}: {
  onAddBranch: () => void;
  onInviteAdmin: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 py-16 text-center sm:py-20">
      <span className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--blue)]">
        <Building2 className="size-7" aria-hidden />
      </span>
      <h1 className="text-sn-xl font-bold tracking-[-0.04em] text-[color:var(--t1)] sm:text-sn-2xl">
        Welcome. Set up your first branch
      </h1>
      <p className="mt-3 max-w-lg text-sn-base leading-relaxed text-[color:var(--t2)]">
        You don’t have any branches yet. Add one and run onboarding yourself, or invite a branch
        admin (dealership manager) who will log into the admin panel and complete the same
        onboarding flow for that location.
      </p>

      <div className="mt-10 grid w-full gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={onAddBranch}
          className={cn(
            'flex flex-col items-start gap-3 rounded-2xl border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] p-6 text-left transition-colors',
            'hover:border-[color:var(--blue)]/50 hover:bg-[color:var(--s4)]',
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-[color:var(--blue)] text-white">
            <Plus className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
              I’ll onboard this branch
            </span>
            <span className="mt-1.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Add the branch name and location, then go through Company Information and setup. Same path
              store admins use.
            </span>
          </span>
          <span className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-2 w-full text-center')}>
            Add a branch
          </span>
        </button>

        <button
          type="button"
          onClick={onInviteAdmin}
          className={cn(
            'flex flex-col items-start gap-3 rounded-2xl border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] p-6 text-left transition-colors',
            'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s4)]',
          )}
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-[color:var(--blue)] text-white">
            <UserPlus className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
              Invite a branch admin
            </span>
            <span className="mt-1.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Create the branch, then invite a manager. They sign in as Admin and complete
              onboarding for that rooftop.
            </span>
          </span>
          <span className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-2 w-full text-center')}>
            Invite manager
          </span>
        </button>
      </div>
    </div>
  );
}
