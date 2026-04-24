'use client';

import type { ReactNode } from 'react';
import { LoadingStatus, SkCircle, SkRect, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkChartRow, SkPageHeader, SkTable } from '@/components/ui/SalesNestSkeletonSections';

function WithRouteSweep({ fullWidth, children }: { fullWidth?: boolean; children: ReactNode }) {
  return (
    <>
      <SnLoadingBar fullWidth={fullWidth} />
      {children}
    </>
  );
}

/** Generic hatch admin “void” — matches roster / settings style pages. */
export function HatchFullPageSkeleton({ page, detail }: { page: string; detail: string }) {
  return (
    <WithRouteSweep>
      <div className="mx-auto w-full max-w-[960px] space-y-5 px-4 py-8 sm:px-6">
        <LoadingStatus page={page} detail={detail} />
        <SkPageHeader />
        <SkTable rows={4} showFilter={false} />
      </div>
    </WithRouteSweep>
  );
}

/** Module editor — toolbar + main canvas + side column. */
export function HatchModuleEditorSkeleton() {
  return (
    <WithRouteSweep>
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
        <LoadingStatus page="Module editor" detail="loading course and module structure" />
        <div className="flex flex-wrap gap-2 border-b border-border/50 pb-3">
          <SkRect width={100} height={32} borderRadius={8} />
          <SkRect width={88} height={32} borderRadius={8} />
          <SkRect width={124} height={32} borderRadius={8} />
        </div>
        <div className="grid min-h-[280px] flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
          <SkRect width="100%" height={360} borderRadius={12} />
          <div className="hidden space-y-3 lg:block">
            <SkText width="75%" height={14} borderRadius={4} />
            <SkRect width="100%" height={100} borderRadius={10} />
            <SkRect width="100%" height={88} borderRadius={10} />
          </div>
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** Invite flow — centered headline + form placeholders. */
export function HatchInviteSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <LoadingStatus page="Invite team" detail="loading workspace and checklist" />
        <div className="mx-auto flex max-w-lg flex-col items-center space-y-2">
          <SkText width={100} height={10} borderRadius={4} />
          <SkText width={280} height={26} borderRadius={6} />
          <SkText width="100%" height={14} borderRadius={4} />
        </div>
        <SkRect width="100%" height={52} borderRadius={12} />
        <div className="flex flex-wrap justify-center gap-2">
          <SkRect width={140} height={40} borderRadius={10} />
          <SkRect width={100} height={40} borderRadius={10} />
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** Setup index redirect — minimal. */
export function HatchSetupRedirectSkeleton() {
  return (
    <WithRouteSweep>
      <div className="flex flex-col items-center gap-5 py-24">
        <LoadingStatus page="Setup" detail="preparing your next setup step" />
        <SkText width={220} height={12} borderRadius={4} />
      </div>
    </WithRouteSweep>
  );
}

/** Learner training hub — module cards. */
export function HatchLearnTrainingSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-10">
        <LoadingStatus page="My training" detail="loading assigned modules" />
        <SkPageHeader />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <SkRect key={i} width="100%" height={118} borderRadius={14} />
          ))}
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** Course hub — path row + shelf. */
export function HatchCourseHubSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-8 sm:px-6">
        <LoadingStatus page="The Lab" detail="loading courses and published modules" />
        <SkPageHeader />
        <div className="flex flex-wrap gap-2">
          <SkRect width={160} height={36} borderRadius={8} />
          <SkRect width={120} height={36} borderRadius={8} />
        </div>
        <SkRect width="100%" height={220} borderRadius={14} />
        <SkTable rows={3} showFilter />
      </div>
    </WithRouteSweep>
  );
}

/** Team progress analytics — snapshot + charts + table. */
export function HatchTeamProgressSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto w-full max-w-[1200px] space-y-8 px-4 py-8 sm:px-6">
        <LoadingStatus page="Team overview" detail="loading cohort analytics and score trends" />
        <SkPageHeader />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <SkRect key={i} width="100%" height={76} borderRadius={12} />
          ))}
        </div>
        <SkChartRow />
        <SkTable rows={5} showFilter={false} />
      </div>
    </WithRouteSweep>
  );
}

/** Module preview — reader chrome. */
export function HatchModulePreviewSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto max-w-[900px] space-y-5 px-4 py-10">
        <LoadingStatus page="Preview" detail="loading published course preview" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SkText width={200} height={18} borderRadius={5} />
          <div className="flex gap-2">
            <SkRect width={88} height={32} borderRadius={8} />
            <SkRect width={88} height={32} borderRadius={8} />
          </div>
        </div>
        <SkRect width="100%" height={320} borderRadius={14} />
      </div>
    </WithRouteSweep>
  );
}

/** Learning home — hero + cards. */
export function HatchLearnHomeSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
        <LoadingStatus page="Learning home" detail="loading your assignments and streak" />
        <SkRect width="100%" height={140} borderRadius={16} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <SkRect key={i} width="100%" height={96} borderRadius={14} />
          ))}
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** History & scores — list rows. */
export function HatchLearnHistorySkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-10">
        <LoadingStatus page="History" detail="loading practice sessions and scores" />
        <SkPageHeader />
        <SkTable rows={6} showFilter={false} />
      </div>
    </WithRouteSweep>
  );
}

/** Learner module room — lesson canvas. */
export function HatchLearnModuleRoomSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto flex min-h-[50vh] w-full max-w-4xl flex-col gap-4 px-4 py-10">
        <LoadingStatus page="Module" detail="loading lesson content" />
        <div className="flex gap-2">
          <SkRect width={96} height={36} borderRadius={8} />
          <SkRect width={120} height={36} borderRadius={8} />
        </div>
        <SkRect width="100%" height={400} borderRadius={14} />
      </div>
    </WithRouteSweep>
  );
}

/** Drawer / dialog — compact block (e.g. rep detail). No fixed top bar — avoids stacking over modals. */
export function HatchDialogDetailSkeleton() {
  return (
    <div className="space-y-4 py-4">
      <SkText width={200} height={22} borderRadius={5} />
      <SkText width="90%" height={14} borderRadius={4} />
      <SkRect width="100%" height={200} borderRadius={12} />
      <SkTable rows={3} showFilter={false} />
    </div>
  );
}

/** Placement flow bootstrap (index / quiz / calls / results initial load). */
export function HatchPlacementBootstrapSkeleton() {
  return (
    <WithRouteSweep>
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-12">
        <LoadingStatus page="Placement" detail="loading assessment configuration" />
        <SkPageHeader />
        <SkRect width="100%" height={120} borderRadius={14} />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <SkRect key={i} width="100%" height={88} borderRadius={12} />
          ))}
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** Invite token landing — card-shaped. */
export function HatchInviteAcceptSkeleton() {
  return (
    <WithRouteSweep fullWidth>
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-8 shadow-sm">
          <SkCircle size={44} className="mx-auto" />
          <SkText width={200} height={18} borderRadius={6} className="mx-auto" />
          <SkText width="100%" height={12} borderRadius={4} />
          <SkText width="75%" height={12} borderRadius={4} className="mx-auto" />
          <SkRect width="100%" height={44} borderRadius={10} className="mt-2" />
        </div>
      </div>
    </WithRouteSweep>
  );
}

/** Graduation / completion screen while enrollment loads. */
export function HatchCelebrationSkeleton() {
  return (
    <WithRouteSweep>
      <div className="flex flex-col items-center justify-center gap-5 py-20">
        <LoadingStatus page="Graduation" detail="loading your completion summary" />
        <SkRect width={300} height={220} borderRadius={20} />
      </div>
    </WithRouteSweep>
  );
}

/** Snippet under a hero card while a query resolves (capstone / assessment). */
export function HatchInlineQuerySkeleton({ message }: { message: string }) {
  return (
    <div className="mt-8 space-y-3">
      <div className="sn-loading-status">
        <div className="sn-loading-dot" aria-hidden />
        <span className="sn-loading-label">{message}</span>
      </div>
      <SkRect width="100%" height={44} borderRadius={10} />
    </div>
  );
}
