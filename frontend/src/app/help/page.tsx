'use client';

import { LandingNav } from '@/app/components/LandingNav';
import { LandingFooter } from '@/app/components/LandingFooter';
import { HelpCenterContent } from '@/components/help/HelpCenterContent';

export default function HelpCenterPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col scroll-smooth">
      <LandingNav />
      <HelpCenterContent />
      <LandingFooter />
    </div>
  );
}
