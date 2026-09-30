'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Dna, Loader2, Mail, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { assignStoreDna } from '@/features/owner-portfolio/api';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { ENTERPRISE_PAGE_TYPOGRAPHY, ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';

export function OwnerLocationSetupPage() {
  const router = useRouter();
  const search = useSearchParams();
  const qc = useQueryClient();
  const unitId = search.get('unit') ?? '';
  const inviteFirst = search.get('intent') === 'invite';
  const [email, setEmail] = useState('');
  const [inviteSent, setInviteSent] = useState(false);

  const query = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load locations');
      return res.data;
    },
  });

  const store = useMemo(
    () => (query.data ?? []).find((d) => d.id === unitId) ?? null,
    [query.data, unitId],
  );

  const activate = useMutation({
    mutationFn: async (id: string) => {
      const res = await selectDealership(id);
      if (res.error) throw new Error(res.error);
      writeActiveUnitId(id);
      return id;
    },
  });

  const invite = useMutation({
    mutationFn: async () => {
      if (!unitId) throw new Error('Missing location');
      await activate.mutateAsync(unitId);
      const assigned = await assignStoreDna({
        organization_id: unitId,
        dna_setup_mode: 'invite',
        manager_email: email.trim().toLowerCase(),
      });
      if (assigned.error) throw new Error(assigned.error);
      return assigned.data;
    },
    onSuccess: () => {
      setInviteSent(true);
      void qc.invalidateQueries({ queryKey: ['owner-managers'] });
    },
  });

  async function setupMyself() {
    if (!unitId) return;
    await activate.mutateAsync(unitId);
    router.push(`/onboarding/owner/dna?units=${encodeURIComponent(unitId)}`);
  }

  if (!unitId) {
    return (
      <div className={cn(ENTERPRISE_PAGE_TYPOGRAPHY, 'mx-auto max-w-xl px-5 py-16')}>
        <p className="text-sn-base text-[color:var(--t2)]">No branch selected.</p>
        <button
          type="button"
          className="mt-4 text-sn-base font-medium text-[color:var(--blue)]"
          onClick={() => router.push('/owner')}
        >
          Back to portfolio
        </button>
      </div>
    );
  }

  const place = [store?.brand, store?.location_city, store?.location_region]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={cn(
        ENTERPRISE_PAGE_TYPOGRAPHY,
        'relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--bg)]',
      )}
    >
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <SalesNestLogo variant="full" className="mb-8 text-base sm:text-lg" />

        <OwnerPageHeader
          branchSwitcher={false}
          eyebrow="New branch"
          title={`Set up ${store?.name ?? 'this branch'}`}
          subtitle={
            <>
              {place ? <span className="mb-2 block">{place}</span> : null}
              {inviteFirst
                ? 'Invite a manager to finish onboarding for this store.'
                : 'Run onboarding yourself, or invite a manager to finish it.'}
            </>
          }
        />

        <div
          className={cn(
            'mt-8 grid gap-4',
            inviteFirst ? 'sm:grid-cols-1' : 'sm:grid-cols-2',
          )}
        >
          {!inviteFirst ? (
            <button
              type="button"
              onClick={() => void setupMyself()}
              disabled={activate.isPending}
              className={cn(
                ENTERPRISE_SURFACE_PANEL,
                'flex flex-col items-start gap-3 p-5 text-left transition-colors',
                'hover:border-[color:var(--blue)]/45',
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-[color:var(--bt)] text-[color:var(--blue)]">
                <Dna className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
                  I’ll set it up
                </span>
                <span className="mt-1.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  Open Sense onboarding for this branch — upload documents, analyze, and review DNA
                  the same way store admins do.
                </span>
              </span>
              <span className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-1')}>
                {activate.isPending ? 'Opening…' : 'Start onboarding'}
              </span>
            </button>
          ) : null}

          <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col gap-3 p-5')}>
            <span className="flex size-10 items-center justify-center rounded-[10px] bg-[color:var(--s4)] text-[color:var(--t1)]">
              <UserPlus className="size-5" aria-hidden />
            </span>
            <div>
              <p className="text-sn-base font-semibold text-[color:var(--t1)]">
                Invite a branch admin
              </p>
              <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                They get Admin access to this branch only, then go through onboarding in the admin
                panel.
              </p>
            </div>
            {inviteSent ? (
              <div className="space-y-3">
                <p className="rounded-[8px] bg-[color:var(--gt)] px-3 py-2 text-sn-sm text-[color:var(--g)]">
                  Invite sent. They’ll finish branch onboarding after signing in.
                </p>
                <button
                  type="button"
                  onClick={() => router.push('/owner')}
                  className={cn(SETTINGS_PRIMARY_BUTTON, 'w-full')}
                >
                  Back to portfolio
                </button>
              </div>
            ) : (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (email.trim()) invite.mutate();
                }}
              >
                <input
                  type="email"
                  required
                  autoFocus={inviteFirst}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@dealership.com"
                  className={SETTINGS_INPUT_CLASS}
                />
                {invite.isError && (
                  <p className="text-sn-sm text-red-400">
                    {invite.error instanceof Error ? invite.error.message : 'Could not send invite'}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={invite.isPending || !email.trim()}
                  className={cn(SETTINGS_PRIMARY_BUTTON, 'flex items-center justify-center gap-2')}
                >
                  {invite.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Mail className="size-3.5" aria-hidden />
                  )}
                  Send admin invite
                </button>
              </form>
            )}
          </div>

          {inviteFirst ? (
            <button
              type="button"
              onClick={() => void setupMyself()}
              disabled={activate.isPending}
              className="text-left text-sn-sm font-medium text-[color:var(--t2)] underline-offset-2 hover:text-[color:var(--t1)] hover:underline"
            >
              Prefer to onboard yourself? Start Sense onboarding instead
            </button>
          ) : null}
        </div>

        <div className="mt-8 flex flex-wrap gap-4">
          <button
            type="button"
            onClick={async () => {
              if (!unitId) return;
              await assignStoreDna({ organization_id: unitId, dna_setup_mode: 'later' });
              router.push('/owner');
            }}
            className="inline-flex items-center gap-1.5 text-sn-base font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
          >
            Decide later
          </button>
          <button
            type="button"
            onClick={() => router.push('/owner')}
            className="inline-flex items-center gap-1.5 text-sn-base font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
          >
            <Building2 className="size-3.5" aria-hidden />
            Back to portfolio
          </button>
        </div>
      </div>
    </div>
  );
}
