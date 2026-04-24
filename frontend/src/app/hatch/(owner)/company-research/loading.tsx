import { LoadingStatus, SkRect, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkIntelFeed, SkMetricStrip, SkPageHeader } from '@/components/ui/SalesNestSkeletonSections';

export default function IntelligenceHubLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[18px] px-4 py-6 sm:px-6 lg:px-8">
        <SkPageHeader />
        <LoadingStatus page="Intelligence Hub" detail="analysing market signals and program context" />
        <SkMetricStrip />
        <div className="rounded-[13px] border p-5" style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}>
          <SkText width={160} height={14} borderRadius={5} className="mb-1" />
          <SkText width={240} height={10} borderRadius={4} className="mb-4" />
          <SkRect width="100%" height={200} borderRadius={8} />
        </div>
        <div>
          <SkText width={96} height={10} borderRadius={4} className="mb-1" />
          <SkText width={220} height={16} borderRadius={5} className="mb-3.5" />
          <SkIntelFeed />
        </div>
      </div>
    </>
  );
}
