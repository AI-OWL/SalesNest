'use client';

import type { RefObject } from 'react';
import type { ActionItem, BriefingStore } from './api';
import { ActionItemsTab } from './actions/ActionItemsTab';

/** Scroll anchor wrapper for optional combined briefing layouts. */
export function BriefingApprovalsPanel({
  panelRef,
  pending,
  recentlyDecided,
  stores,
  actingId,
  onDecide,
  onBulkApprove,
}: {
  panelRef?: RefObject<HTMLDivElement>;
  pending: ActionItem[];
  recentlyDecided: ActionItem[];
  stores: BriefingStore[];
  actingId?: string | null;
  onDecide: (actionId: string, decision: 'approved' | 'declined') => void;
  onBulkApprove: (actionIds: string[]) => void;
}) {
  return (
    <div ref={panelRef} id="briefing-approvals" className="scroll-mt-6">
      <ActionItemsTab
        pending={pending}
        recentlyDecided={recentlyDecided}
        stores={stores}
        actingId={actingId}
        onDecide={onDecide}
        onBulkApprove={onBulkApprove}
      />
    </div>
  );
}