'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FluidDropdown, type FluidDropdownItem } from '@/components/ui/fluid-dropdown';
import { listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { AddBranchDialog } from '@/features/owner-portfolio/AddBranchDialog';
import { isOwnerRole, writeActiveUnitId } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';

export function DealershipSwitcher() {
  const role = useAuthRole();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);

  const query = useQuery({
    queryKey: ['owner-dealerships'],
    enabled: isOwnerRole(role),
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'locations');
      return res.data;
    },
  });

  const pick = useMutation({
    mutationFn: async (id: string) => {
      const res = await selectDealership(id);
      if (res.error) throw new Error(res.error);
      writeActiveUnitId(id);
      return id;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-dashboard'] });
      qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      if (pathname?.startsWith('/owner')) {
        router.refresh();
      } else {
        router.push('/dashboard');
        router.refresh();
      }
    },
  });

  if (!isOwnerRole(role)) return null;

  const locations = query.data ?? [];

  // Build items for FluidDropdown — each dealership is an option
  const items: FluidDropdownItem[] = locations.map((d) => ({
    id: d.id,
    label: d.name,
    icon: Building2,
    color: 'var(--blue)',
  }));

  const activeId = locations.find((d) => d.is_active)?.id ?? locations[0]?.id ?? '';

  if (!items.length) {
    return (
      <div className="mx-2.5 mb-2">
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] text-[color:var(--t3)]',
            'hover:bg-[color:var(--s3)] hover:text-[color:var(--t2)] transition-colors',
          )}
        >
          <Building2 className="size-3.5 shrink-0" aria-hidden />
          Add a branch
        </button>
        <AddBranchDialog
          open={addOpen}
          onOpenChange={setAddOpen}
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

  return (
    <div className="mx-2 mb-1 px-0.5">
      <FluidDropdown
        items={items}
        value={activeId}
        onChange={(id) => pick.mutate(id)}
        placeholder="Select a branch"
        searchPlaceholder="Search branches…"
        disabled={pick.isPending || query.isLoading}
        variant="plain"
        showTriggerSublabel={false}
      />
    </div>
  );
}
