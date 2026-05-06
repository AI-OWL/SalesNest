import { DashboardActivitiesDemo } from '@/components/ui/dashboard-activities';

export const metadata = {
  title: 'Recent activity (demo) · Lab',
  description: 'Interactive demo of the RecentActivityFeed component.',
};

export default function LabDashboardActivitiesPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)] px-6 py-8">
      <header className="mb-8 max-w-2xl">
        <h1 className="text-lg font-semibold tracking-tight text-[color:var(--t1)]">Lab · Recent activity</h1>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--t3)]">
          Live demo of{' '}
          <code className="rounded bg-[color:var(--s3)] px-1.5 py-0.5 text-[12px] text-[color:var(--t2)]">
            DashboardActivitiesDemo
          </code>{' '}
          from{' '}
          <code className="rounded bg-[color:var(--s3)] px-1.5 py-0.5 text-[12px] text-[color:var(--t2)]">
            @/components/ui/dashboard-activities
          </code>
          . New item appears after 3s; one item is removed after 6s.
        </p>
      </header>
      <DashboardActivitiesDemo />
    </div>
  );
}
