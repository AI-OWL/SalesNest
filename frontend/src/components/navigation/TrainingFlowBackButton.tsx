'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TrainingFlowBackButtonProps = {
  className?: string;
  /** Defaults to "Back". */
  ariaLabel?: string;
} & (
  | { href: string; onBack?: undefined }
  | { href?: undefined; onBack: () => void }
);

/**
 * Circular primary back control used across AI Practice and Train on Lead flows
 * so headers stay visually consistent.
 */
export function TrainingFlowBackButton({
  href,
  onBack,
  className,
  ariaLabel = 'Back',
}: TrainingFlowBackButtonProps) {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="default"
      size="icon-lg"
      onClick={() => {
        if (onBack) onBack();
        else if (href) router.push(href);
      }}
      className={cn(
        'shrink-0 rounded-full p-0 [&_svg]:h-6 [&_svg]:w-6',
        className,
      )}
      aria-label={ariaLabel}
    >
      <ArrowLeft aria-hidden />
    </Button>
  );
}
