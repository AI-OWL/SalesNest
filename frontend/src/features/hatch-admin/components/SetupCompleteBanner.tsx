'use client';

import { useRouter } from 'next/navigation';
import { PartyPopper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SetupCompleteBannerProps {
  className?: string;
}

export function SetupCompleteBanner({ className }: SetupCompleteBannerProps) {
  const router = useRouter();

  return (
    <div
      className={cn(
        'p-6 rounded-xl bg-gradient-success border border-success/30 text-center',
        className,
      )}
    >
      <PartyPopper className="w-10 h-10 text-success mx-auto mb-3" />
      <h3 className="text-lg font-bold text-foreground">
        Setup Complete!
      </h3>
      <p className="text-sm text-muted-foreground mt-1 mb-4">
        Your Hatch onboarding program is ready. Invite new hires to get started.
      </p>
      <Button onClick={() => router.push('/hatch/admin/invite')}>
        Invite New Hires
      </Button>
    </div>
  );
}
