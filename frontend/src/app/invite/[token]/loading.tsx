import { HatchInviteAcceptSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function InviteTokenLoading() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[color:var(--bg)] px-4 py-10">
      <HatchInviteAcceptSkeleton />
    </div>
  );
}
