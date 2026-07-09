'use client';

import { type ReactNode } from 'react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { cn } from '@/lib/utils';

type TeamInviteActivityListProps = {
  items: unknown[];
  pageSize: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  empty: ReactNode;
  emptyPlacement?: 'center' | 'top';
  showPaginationWhenEmpty?: boolean;
  listMaxHeight?: number | null;
  children: ReactNode;
};

export function TeamInviteActivityList({
  items,
  pageSize,
  page,
  totalPages,
  onPageChange,
  loading,
  empty,
  emptyPlacement = 'center',
  showPaginationWhenEmpty = false,
  listMaxHeight = null,
  children,
}: TeamInviteActivityListProps) {
  return (
    <div className="flex min-h-0 flex-col">
      <div
        className={cn('sn-scrollbar-none', listMaxHeight != null && 'overflow-y-auto')}
        style={listMaxHeight != null ? { maxHeight: listMaxHeight } : undefined}
      >
        {loading ? (
          <div className="divide-y divide-[color:var(--line2)]">
            {Array.from({ length: Math.min(pageSize, 5) }).map((_, index) => (
              <div key={index} className="h-[48px] animate-pulse bg-[color:var(--s3)]/40 px-5" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              'flex min-h-[100px] justify-center px-5 py-6',
              emptyPlacement === 'top' ? 'items-start pt-8' : 'items-center',
            )}
          >
            {empty}
          </div>
        ) : (
          children
        )}
      </div>

      {!loading && (items.length > 0 || showPaginationWhenEmpty) ? (
        <DataTablePagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={items.length}
          itemsPerPage={pageSize}
          onPageChange={onPageChange}
          showWhenEmpty={showPaginationWhenEmpty}
        />
      ) : null}
    </div>
  );
}
