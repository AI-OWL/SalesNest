import type { ReactNode } from 'react';
import { LandingNav } from '@/app/components/LandingNav';
import { LandingFooter } from '@/app/components/LandingFooter';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex flex-col not-italic">
      <LandingNav />
      <main className="flex-1">{children}</main>
      <LandingFooter />
    </div>
  );
}
