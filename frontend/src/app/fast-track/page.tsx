import dynamic from 'next/dynamic';

const FastTrackClient = dynamic(() => import('./FastTrackClient'), {
  loading: () => (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-500/40 border-t-emerald-500" />
    </div>
  ),
});

export default function FastTrackPage() {
  return <FastTrackClient />;
}
