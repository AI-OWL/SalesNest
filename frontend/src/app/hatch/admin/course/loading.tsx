import { LoadingStatus, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader, SkPathCards, SkTable } from '@/components/ui/SalesNestSkeletonSections';

export default function CourseHubLoading() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[18px] px-4 py-6 sm:px-6 lg:px-8">
        <SkPageHeader />
        <LoadingStatus page="The Lab" detail="preparing modules and training paths" />
        <SkPathCards />
        <SkTable rows={5} showFilter />
      </div>
    </>
  );
}
