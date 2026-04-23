import { LoadingStatus, SkRect, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader } from '@/components/ui/SalesNestSkeletonSections';

export default function IntegrationsLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[18px] px-4 py-6 sm:px-6">
        <SkPageHeader />
        <LoadingStatus page="Integrations" detail="checking connection status for integrations" />
        <div
          className="flex items-center gap-3 rounded-[11px] border px-4 py-3.5"
          style={{ background: 'var(--bg-2)', borderColor: 'var(--border-1)' }}
        >
          <div className="sn-sk-circle h-4 w-4 shrink-0" />
          <SkText className="min-w-0 flex-1" height={12} borderRadius={4} />
          <SkRect width={88} height={28} borderRadius={7} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[13px] border p-5"
              style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
            >
              <SkRect width={40} height={40} borderRadius={10} className="mb-3" />
              <SkText width={96} height={14} borderRadius={5} className="mb-2" />
              <SkText width="100%" height={10} borderRadius={4} className="mb-1" />
              <SkText width="70%" height={10} borderRadius={4} className="mb-3.5" />
              <SkRect width="100%" height={28} borderRadius={7} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
