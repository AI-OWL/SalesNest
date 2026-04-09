'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface DnaFieldLabelProps {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
  className?: string;
}

export function DnaFieldLabel({
  htmlFor,
  children,
  required,
  className,
}: DnaFieldLabelProps) {
  return (
    <Label
      htmlFor={htmlFor}
      className={cn('flex flex-wrap items-center gap-2 text-sm font-medium', className)}
    >
      <span>{children}</span>
      {required ? (
        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md border border-border bg-muted/60 text-muted-foreground">
          Required
        </span>
      ) : (
        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
          Optional
        </span>
      )}
    </Label>
  );
}
