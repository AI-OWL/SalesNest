import { LoadingStatus, SkBar, SkCircle, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader } from '@/components/ui/SalesNestSkeletonSections';

export default function LeaderboardLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[18px] px-4 py-6 sm:px-6">
        <SkPageHeader />
        <LoadingStatus page="Leaderboard" detail="calculating rep rankings and performance scores" />
        <div
          className="flex min-h-[160px] items-end justify-center gap-6 rounded-[13px] border p-6"
          style={{
            background: 'linear-gradient(135deg, rgba(45,212,191,0.06), rgba(99,102,241,0.04))',
            borderColor: 'var(--border-1)',
          }}
        >
          {[48, 56, 44].map((size, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2">
              <SkCircle size={size} />
              <SkText width={64} height={12} borderRadius={4} />
              <SkText width={36} height={16} borderRadius={4} />
              <div className="sn-sk w-[60px] rounded-t-md" style={{ height: [50, 80, 36][idx] }} />
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-[13px] border" style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}>
          <div className="border-b px-4 py-3.5" style={{ borderColor: 'var(--border-1)' }}>
            <SkText width={180} height={14} borderRadius={5} />
          </div>
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0"
              style={{ borderColor: 'var(--border-1)' }}
            >
              <SkCircle size={22} />
              <SkCircle size={32} />
              <div className="min-w-0 flex-1 space-y-1">
                <SkText width={`${100 + i * 10}px`} height={13} borderRadius={4} />
                <SkText width={88} height={10} borderRadius={4} />
              </div>
              <SkBar width={80} height={5} />
              <SkText width={28} height={14} borderRadius={4} className="ml-2" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
