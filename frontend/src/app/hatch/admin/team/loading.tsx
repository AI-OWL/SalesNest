import { LoadingStatus, SkCircle, SkRect, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader } from '@/components/ui/SalesNestSkeletonSections';

export default function ProgramTeamLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-[18px] px-4 py-6 sm:px-6 lg:px-8">
        <SkPageHeader />
        <LoadingStatus page="Program Team" detail="fetching team members, roles, and invitations" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-[11px] border p-4"
                style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
              >
                <SkText width={88} height={9} borderRadius={4} className="mb-2.5" />
                <SkText width={44} height={26} borderRadius={6} />
              </div>
            ))}
          </div>
          <SkRect width={128} height={36} borderRadius={7} className="shrink-0" />
        </div>
        <div className="overflow-hidden rounded-[13px] border" style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}>
          <div
            className="flex items-center justify-between gap-3 border-b px-4 py-3.5"
            style={{ borderColor: 'var(--border-1)' }}
          >
            <SkText width={160} height={15} borderRadius={5} />
            <SkRect width={130} height={26} borderRadius={7} />
          </div>
          <div className="flex flex-wrap gap-2 border-b px-4 py-2.5" style={{ borderColor: 'var(--border-1)' }}>
            {[60, 80, 75, 55].map((w, i) => (
              <SkRect key={i} width={w} height={26} borderRadius={6} />
            ))}
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center border-b px-4 py-3 last:border-b-0"
              style={{ borderColor: 'var(--border-1)' }}
            >
              <SkCircle size={36} />
              <div className="ml-2.5 min-w-0 flex-1 space-y-1">
                <SkText width={`${160 + i * 8}px`} height={13} borderRadius={4} />
                <SkText width={`${120 + i * 4}px`} height={10} borderRadius={4} />
              </div>
              <SkRect width={68} height={22} borderRadius={99} className="mx-3" />
              <SkRect width={28} height={28} borderRadius={6} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
