import { LoadingStatus, SkRect, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader } from '@/components/ui/SalesNestSkeletonSections';

export default function CompanyDnaLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-[18px] px-4 py-6 sm:px-6 lg:px-8">
        <SkPageHeader />
        <LoadingStatus page="Company DNA" detail="loading your company intelligence profile" />
        <div
          className="rounded-2xl border p-6"
          style={{
            background: 'linear-gradient(135deg, rgba(45,212,191,0.06), rgba(99,102,241,0.04))',
            borderColor: 'var(--border-1)',
          }}
        >
          <div className="mb-5 flex flex-wrap items-start gap-4">
            <SkRect width={48} height={48} borderRadius={10} />
            <div className="min-w-0 flex-1 space-y-2">
              <SkText width={220} height={18} borderRadius={6} />
              <SkText width="100%" height={12} borderRadius={4} />
              <SkText width="80%" height={12} borderRadius={4} />
            </div>
            <SkRect width={96} height={28} borderRadius={7} />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="rounded-[10px] p-3.5" style={{ background: 'var(--bg-2)' }}>
                <SkText width={72} height={11} borderRadius={4} className="mb-1" />
                <SkText width="90%" height={10} borderRadius={4} />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {[0, 1].map((panel) => (
            <div
              key={panel}
              className="rounded-[13px] border p-5"
              style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
            >
              <SkText width={140} height={14} borderRadius={5} className="mb-1" />
              <SkText width={200} height={10} borderRadius={4} className="mb-4" />
              {[1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-2 border-b py-2 last:border-b-0"
                  style={{ borderColor: 'var(--border-1)' }}
                >
                  <span className="sn-sk inline-block h-1.5 w-1.5 shrink-0 rounded-full" />
                  <SkText className="min-w-0 flex-1" height={12} borderRadius={4} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
