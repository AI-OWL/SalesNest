import { LoadingStatus, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader, SkTable } from '@/components/ui/SalesNestSkeletonSections';

export default function SessionsLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[18px] px-4 py-6 sm:px-6">
        <SkPageHeader />
        <LoadingStatus page="Sessions" detail="fetching voice practice history and scores" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-[11px] border p-4"
              style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
            >
              <SkText width={88} height={9} borderRadius={4} className="mb-2.5" />
              <SkText width={48} height={26} borderRadius={6} className="mb-2" />
              <SkText width={120} height={9} borderRadius={4} />
            </div>
          ))}
        </div>
        <div className="rounded-[13px] border p-5" style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}>
          <SkText width={140} height={14} borderRadius={5} className="mb-1" />
          <SkText width={200} height={10} borderRadius={4} className="mb-4" />
          <div className="flex h-[140px] items-end gap-1">
            {[50, 80, 60, 100, 90, 70, 85, 60, 95, 80, 65, 75, 88, 70].map((h, idx) => (
              <div key={idx} className="sn-sk flex-1 rounded-t" style={{ height: `${h}%`, minHeight: 20 }} />
            ))}
          </div>
        </div>
        <SkTable rows={5} showFilter={false} />
      </div>
    </>
  );
}
