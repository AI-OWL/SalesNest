'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Mail, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createDealership, selectDealership, assignStoreDna } from '@/features/owner-portfolio/api';
import { writeActiveUnitId } from '@/lib/auth/roles';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type SetupPath = 'self' | 'invite' | 'later';

export function AddBranchDialog({
  open,
  onOpenChange,
  onCreated,
  defaultInvite = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: (id: string, opts?: { invited?: boolean; setupSelf?: boolean }) => void;
  defaultInvite?: boolean;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [path, setPath] = useState<SetupPath>(defaultInvite ? 'invite' : 'self');
  const [adminEmail, setAdminEmail] = useState('');

  const add = useMutation({
    mutationFn: async () => {
      const res = await createDealership({
        name: name.trim(),
        brand: brand.trim() || undefined,
        location_city: city.trim() || undefined,
        location_region: region.trim() || undefined,
        location_name: name.trim(),
      });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not add branch');
      const selected = await selectDealership(res.data.id);
      if (!selected.error) writeActiveUnitId(res.data.id);

      const assigned = await assignStoreDna({
        organization_id: res.data.id,
        dna_setup_mode: path,
        manager_email: path === 'invite' ? adminEmail.trim().toLowerCase() : undefined,
      });
      if (assigned.error) throw new Error(assigned.error);

      return {
        row: res.data,
        invited: path === 'invite' && Boolean(adminEmail.trim()),
        setupSelf: path === 'self',
      };
    },
    onSuccess: async ({ row, invited, setupSelf }) => {
      await qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      await qc.invalidateQueries({ queryKey: ['owner-dashboard'] });
      await qc.invalidateQueries({ queryKey: ['owner-managers'] });
      setName('');
      setBrand('');
      setCity('');
      setRegion('');
      setAdminEmail('');
      setPath(defaultInvite ? 'invite' : 'self');
      onOpenChange(false);
      onCreated(row.id, { invited, setupSelf });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !add.isPending && onOpenChange(v)}>
      <DialogContent
        className={cn(
          'max-h-[90vh] overflow-y-auto border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
          'w-[calc(100%-1.5rem)] !max-w-2xl gap-5 p-6 sm:p-8',
        )}
      >
        <DialogHeader className="space-y-2 text-left">
          <DialogTitle className="text-sn-xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Add a branch
          </DialogTitle>
          <DialogDescription className="text-sn-base leading-relaxed text-[color:var(--t1)]/80">
            Create the rooftop, then choose who sets up Company Information for this store only.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            if (path === 'invite' && !adminEmail.trim()) return;
            add.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2 sm:col-span-2">
              <label className="text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
                Branch name *
              </label>
              <input
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kia of Austin"
                className={cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md')}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
                Brand
              </label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Kia"
                className={cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md')}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
                City
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Austin"
                className={cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md')}
              />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <label className="text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
                State / region
              </label>
              <input
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g. TX"
                className={cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md')}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setPath('self')}
              className={cn(
                'flex flex-col items-start gap-2 rounded-[12px] border p-4 text-left transition-colors',
                path === 'self'
                  ? 'border-[color:var(--blue)] bg-[color:var(--bt)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s3)] hover:border-[color:var(--blue)]/40',
              )}
            >
              <UserPlus className="size-5 text-[color:var(--blue)]" aria-hidden />
              <span className="text-sn-base font-semibold text-[color:var(--t1)]">
                I’ll set it up
              </span>
              <span className="text-sn-base leading-snug text-[color:var(--t1)]/80">
                Continue to Sense onboarding (document upload and DNA) — the same path admins use.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPath('invite')}
              className={cn(
                'flex flex-col items-start gap-2 rounded-[12px] border p-4 text-left transition-colors',
                path === 'invite'
                  ? 'border-[color:var(--blue)] bg-[color:var(--bt)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s3)] hover:border-[color:var(--blue)]/40',
              )}
            >
              <Mail className="size-5 text-[color:var(--blue)]" aria-hidden />
              <span className="text-sn-base font-semibold text-[color:var(--t1)]">
                Invite branch admin
              </span>
              <span className="text-sn-base leading-snug text-[color:var(--t1)]/80">
                They get Admin access to this branch and finish DNA if it is still open.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPath('later')}
              className={cn(
                'flex flex-col items-start gap-2 rounded-[12px] border p-4 text-left transition-colors',
                path === 'later'
                  ? 'border-[color:var(--blue)] bg-[color:var(--bt)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s3)] hover:border-[color:var(--blue)]/40',
              )}
            >
              <span className="text-sn-base font-semibold text-[color:var(--t1)]">Decide later</span>
              <span className="text-sn-base leading-snug text-[color:var(--t1)]/80">
                The store exists now. Whoever opens it next can run DNA.
              </span>
            </button>
          </div>

          {path === 'invite' ? (
            <div className="flex flex-col gap-2">
              <label className="text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
                Admin email *
              </label>
              <input
                type="email"
                required={path === 'invite'}
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="manager@dealership.com"
                className={cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md')}
              />
            </div>
          ) : null}

          {add.isError && (
            <p className="rounded-[10px] bg-red-500/10 px-4 py-3 text-sn-base text-red-400">
              {add.error instanceof Error ? add.error.message : 'Something went wrong'}
            </p>
          )}

          <DialogFooter className="mt-1 flex flex-col-reverse gap-3 border-t-0 bg-transparent p-0 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => onOpenChange(false)}
              className="h-12 rounded-xl border border-[color:var(--line2)] px-5 text-sn-base font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                add.isPending ||
                !name.trim() ||
                (path === 'invite' && !adminEmail.trim())
              }
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex h-12 items-center gap-2 px-5 text-sn-base')}
            >
              {add.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {add.isPending
                ? 'Working…'
                : path === 'invite'
                  ? 'Create & send invite'
                  : 'Create & continue to setup'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
