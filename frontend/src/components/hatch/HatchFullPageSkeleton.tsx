'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

function pageLoading(label: string) {
  return <RouteMorphLoading label={label} variant="embedded" />;
}

export function HatchFullPageSkeleton({ page }: { page: string; detail: string }) {
  return pageLoading(`Loading ${page}`);
}

export function HatchModuleEditorSkeleton() {
  return pageLoading('Loading editor');
}

export function HatchInviteSkeleton() {
  return pageLoading('Loading invite flow');
}

export function HatchSetupRedirectSkeleton() {
  return pageLoading('Loading setup');
}

export function HatchLearnTrainingSkeleton() {
  return pageLoading('Loading training modules');
}

export function HatchCourseHubSkeleton() {
  return pageLoading('Loading workspace modules');
}

export function HatchTeamProgressSkeleton() {
  return pageLoading('Loading team overview');
}

export function HatchModulePreviewSkeleton() {
  return pageLoading('Loading preview');
}

export function HatchLearnHomeSkeleton() {
  return pageLoading('Loading learning home');
}

export function HatchLearnHistorySkeleton() {
  return pageLoading('Loading history');
}

export function HatchLearnLeaderboardSkeleton() {
  return pageLoading('Loading leaderboard');
}

export function HatchLearnModuleRoomSkeleton() {
  return pageLoading('Loading module');
}

export function HatchDialogDetailSkeleton() {
  return (
    <div className="flex min-h-[120px] flex-col items-center justify-center gap-3 py-6" role="status" aria-busy>
      <div className="h-1 w-36 overflow-hidden rounded-full bg-[color:var(--s4)]" aria-hidden>
        <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
      </div>
      <span className="text-xs text-[color:var(--t3)]">Loading…</span>
    </div>
  );
}

export function HatchPlacementBootstrapSkeleton() {
  return pageLoading('Loading placement');
}

export function HatchInviteAcceptSkeleton() {
  return pageLoading('Loading invitation');
}

export function HatchCelebrationSkeleton() {
  return pageLoading('Loading completion');
}

export function HatchInlineQuerySkeleton({ message }: { message: string }) {
  return (
    <div className="mt-6 flex items-center gap-3 rounded-lg border border-[color:var(--sn-border)] bg-[var(--sn-bg-card)]/60 px-3 py-2.5">
      <div className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-[color:var(--s4)]" aria-hidden>
        <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
      </div>
      <span className="text-xs text-muted-foreground">{message}</span>
    </div>
  );
}
