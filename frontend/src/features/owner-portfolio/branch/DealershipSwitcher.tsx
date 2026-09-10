'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';
import AnimatedDropdown, {
  type AnimatedDropdownItem,
} from '@/components/ui/animated-dropdown';
import { selectDealership } from '@/features/owner-portfolio/api';
import { AddBranchDialog } from '@/features/owner-portfolio/AddBranchDialog';
import { isOwnerRole, writeActiveUnitId } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import {
  OWNER_BRANCH_SCOPED_QUERY_PREFIXES,
  PORTFOLIO_ALL_ID,
  useOwnerActiveBranch,
} from './useOwnerBranch';

function invalidateOwnerBranchQueries(qc: ReturnType<typeof useQueryClient>) {
  for (const key of OWNER_BRANCH_SCOPED_QUERY_PREFIXES) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

export function DealershipSwitcher({
  className,
  placement = 'header',
  showPortfolioAll = true,
}: {
  className?: string;
  /** `header` = top-right chrome; `inline` = denser trigger for gates / empty states */
  placement?: 'header' | 'inline';
  /** Include “All portfolio” so owners can clear branch scope on overview */
  showPortfolioAll?: boolean;
}) {
  const role = useAuthRole();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const { locations, activeId, isLoading, hasBranches } = useOwnerActiveBranch();

  const pick = useMutation({
    mutationFn: async (id: string | null) => {
      const res = await selectDealership(id);
      if (res.error) throw new Error(res.error);
      writeActiveUnitId(id);
      return id;
    },
    onSuccess: (id) => {
      invalidateOwnerBranchQueries(qc);
      if (!id && pathname && !pathname.startsWith('/owner')) {
        router.push('/owner');
      }
      router.refresh();
    },
  });

  if (!isOwnerRole(role)) return null;

  if (!hasBranches && !isLoading) {
    return (
      <div className={cn(placement === 'header' ? 'min-w-[11rem]' : undefined, className)}>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className={cn(
            'inline-flex h-10 items-center gap-2 rounded-[10px] border border-[color:var(--line2)]',
            'bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t2)]',
            'dark:border-[color:rgba(255,255,255,0.14)] dark:bg-[color:var(--s3)]',
            'hover:border-[color:var(--blue)]/40 hover:text-[color:var(--t1)] transition-colors',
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

  const items: AnimatedDropdownItem[] = [
    ...(showPortfolioAll
      ? [
          {
            id: PORTFOLIO_ALL_ID,
            label: 'All portfolio',
            sublabel: 'Every branch',
            icon: LayoutGrid,
            color: 'var(--t2)',
          } satisfies AnimatedDropdownItem,
        ]
      : []),
    ...locations.map((d) => ({
      id: d.id,
      label: d.name,
      sublabel:
        [d.brand, d.location_city, d.location_region].filter(Boolean).join(' · ') || undefined,
      icon: Building2,
      color: 'var(--blue)',
    })),
  ];

  const value = activeId ?? (showPortfolioAll ? PORTFOLIO_ALL_ID : '');

  return (
    <div
      className={cn(
        placement === 'header' && 'w-[min(100%,15.5rem)] min-w-[12.5rem]',
        placement === 'inline' && 'w-full max-w-sm',
        className,
      )}
    >
      <AnimatedDropdown
        options={items}
        value={value}
        onChange={(id) => {
          if (id === PORTFOLIO_ALL_ID) {
            pick.mutate(null);
            return;
          }
          pick.mutate(id);
        }}
        placeholder="Select a branch"
        searchPlaceholder="Search branches…"
        disabled={pick.isPending || isLoading}
        variant="boxed"
        showTriggerSublabel={placement === 'header'}
        triggerClassName={cn(
          placement === 'header' && 'min-h-10 rounded-[10px] pr-2.5',
          pick.isPending && 'opacity-70',
        )}
      />
    </div>
  );
}
