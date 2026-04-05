import dynamic from 'next/dynamic';

const DealDebriefClient = dynamic(() => import('./DealDebriefClient'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  ),
});

export default function DealDebriefPage() {
  return <DealDebriefClient />;
}
