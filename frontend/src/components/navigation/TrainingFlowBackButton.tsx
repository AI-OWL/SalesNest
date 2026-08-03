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
   * `primary` , full accent circle (training flows).
   * `subtle` , quiet control for admin / dashboard-style headers (less visual weight than the title).
   */
  tone?: 'primary' | 'subtle';
} & (
  | { href: string; onBack?: undefined }
  | { href?: undefined; onBack: () => void }
);

/**
 * Circular back control used across AI Practice and training flows;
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
        'shrink-0 p-0',
        subtle
          ? 'h-[28px] w-[28px] rounded-[7px] border border-[color:var(--line)] bg-[var(--s2)] transition-colors duration-150 hover:bg-[var(--s3)] [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-[color:var(--t2)]'
          : 'rounded-full [&_svg]:h-6 [&_svg]:w-6',
        className,
      )}
      aria-label={ariaLabel}
    >
      <ArrowLeft aria-hidden />
    </Button>
  );
}
