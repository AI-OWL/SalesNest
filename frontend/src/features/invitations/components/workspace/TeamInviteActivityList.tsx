'use client';

import { type ReactNode } from 'react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { TEAM_INVITE_LIST_ROW_HEIGHT_PX } from '@/features/invitations/lib/inviteWorkspaceConstants';
import { TEAM_TABLE_PAGINATION_CLASS } from '@/features/team/TeamTablePanel';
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
  /** Scroll cap for embedded layouts. */
  listMaxHeight?: number | null;
  /** Fixed body height , roster / pending / history stay the same size on the invite page. */
  listFixedHeight?: number | null;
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
  listFixedHeight = null,
  children,
}: TeamInviteActivityListProps) {
  const bodyHeight = listFixedHeight ?? listMaxHeight;
  const bodyStyle =
    bodyHeight != null
      ? listFixedHeight != null
        ? { height: bodyHeight, minHeight: bodyHeight, maxHeight: bodyHeight }
        : { maxHeight: bodyHeight }
      : undefined;

  return (
    <div className="flex min-h-0 flex-col">
      <div
        className={cn('sn-scrollbar-none', bodyHeight != null && 'overflow-y-auto')}
        style={bodyStyle}
      >
        {loading ? (
          <div className="divide-y divide-[color:var(--line2)]">
            {Array.from({ length: pageSize }).map((_, index) => (
              <div
                key={index}
                className="animate-pulse bg-[color:var(--s3)]/40 px-5"
                style={{
                  height:
                    listFixedHeight != null ? TEAM_INVITE_LIST_ROW_HEIGHT_PX : 48,
                }}
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              'flex justify-center px-5 py-6',
              bodyHeight != null ? 'h-full' : 'min-h-[100px]',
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
          className={TEAM_TABLE_PAGINATION_CLASS}
        />
      ) : null}
    </div>
  );
}
