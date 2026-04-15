'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TrainingFlowBackButtonProps = {
  className?: string;
  /** Defaults to "Back". */
  ariaLabel?: string;
  /**
   * `primary` — full accent circle (training flows).
   * `subtle` — quiet control for admin / dashboard-style headers (less visual weight than the title).
   */
  tone?: 'primary' | 'subtle';
} & (
  | { href: string; onBack?: undefined }
  | { href?: undefined; onBack: () => void }
);

/**
 * Circular back control used across AI Practice and Train on Lead flows;
 * `tone="subtle"` suits Hatch admin and other secondary surfaces.
 */
export function TrainingFlowBackButton({
  href,
  onBack,
  className,
  ariaLabel = 'Back',
  tone = 'primary',
}: TrainingFlowBackButtonProps) {
  const router = useRouter();
  const subtle = tone === 'subtle';
  return (
    <Button
      type="button"
      variant={subtle ? 'outline' : 'default'}
      size={subtle ? 'icon' : 'icon-lg'}
      onClick={() => {
        if (onBack) onBack();
        else if (href) router.push(href);
      }}
      className={cn(
        'shrink-0 rounded-full p-0',
        subtle
          ? 'h-10 w-10 border-border/70 bg-background/80 shadow-sm [&_svg]:h-[18px] [&_svg]:w-[18px] hover:bg-muted'
          : '[&_svg]:h-6 [&_svg]:w-6',
        className,
      )}
      aria-label={ariaLabel}
    >
      <ArrowLeft aria-hidden />
    </Button>
  );
}
