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
      className={cn('flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground', className)}
    >
      <span>{children}</span>
      {required ? (
        <span className="rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Required
        </span>
      ) : (
        <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Optional
        </span>
      )}
    </Label>
  );
}
