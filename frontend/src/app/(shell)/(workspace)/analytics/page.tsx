import { Suspense } from 'react';
import AdminAnalyticsPage from '@/components/analytics/adminPage/AdminAnalyticsPage';

export default function AnalyticsOverviewPage() {
  return (
    <Suspense fallback={null}>
      <AdminAnalyticsPage />
    </Suspense>
  );
}
