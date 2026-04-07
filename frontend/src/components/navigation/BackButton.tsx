'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BackButtonProps {
  /** If set, navigates here instead of browser back. */
  overrideTo?: string;
  label?: string;
  className?: string;
}

export function BackButton({ overrideTo, label = 'Back', className }: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (overrideTo) {
      router.push(overrideTo);
      return;
    }
    router.back();
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className={cn(
        'mb-6 flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground',
        className,
      )}
    >
      <ChevronLeft size={16} aria-hidden />
      {label}
    </button>
  );
}
