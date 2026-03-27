'use client';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Lock, SkipForward } from 'lucide-react';

interface ModuleSkipBadgeProps {
  placedOut: boolean;
  neverSkippable: boolean;
  className?: string;
}

export function ModuleSkipBadge({
  placedOut,
  neverSkippable,
  className,
}: ModuleSkipBadgeProps) {
  if (placedOut) {
    return (
      <Badge variant="success" className={cn('gap-1', className)}>
        <SkipForward className="w-3 h-3" />
        Placed Out
      </Badge>
    );
  }

  if (neverSkippable) {
    return (
      <Badge variant="outline" className={cn('gap-1', className)}>
        <Lock className="w-3 h-3" />
        Required
      </Badge>
    );
  }

  return null;
}
