'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

function morph(label: string) {
  return <RouteMorphLoading label={label} />;
}

export function HatchFullPageSkeleton({ page }: { page: string; detail: string }) {
  return morph(`Loading ${page}`);
}

export function HatchModuleEditorSkeleton() {
  return morph('Loading editor');
}

export function HatchInviteSkeleton() {
  return morph('Loading invite flow');
}

export function HatchSetupRedirectSkeleton() {
  return morph('Loading setup');
}

export function HatchLearnTrainingSkeleton() {
  return morph('Loading training modules');
}

export function HatchCourseHubSkeleton() {
  return morph('Loading workspace modules');
}

export function HatchTeamProgressSkeleton() {
  return morph('Loading team overview');
}

export function HatchModulePreviewSkeleton() {
  return morph('Loading preview');
}

export function HatchLearnHomeSkeleton() {
  return morph('Loading learning home');
}

export function HatchLearnHistorySkeleton() {
  return morph('Loading history');
}

export function HatchLearnLeaderboardSkeleton() {
  return morph('Loading leaderboard');
}

export function HatchLearnModuleRoomSkeleton() {
  return morph('Loading module');
}

export function HatchDialogDetailSkeleton() {
  return <RouteMorphLoading label="Loading details" variant="embedded" />;
}

export function HatchPlacementBootstrapSkeleton() {
  return morph('Loading placement');
}

export function HatchInviteAcceptSkeleton() {
  return morph('Loading invitation');
}

export function HatchCelebrationSkeleton() {
  return morph('Loading completion');
}

export function HatchInlineQuerySkeleton({ message }: { message: string }) {
  return <RouteMorphLoading label={message} variant="embedded" />;
}
