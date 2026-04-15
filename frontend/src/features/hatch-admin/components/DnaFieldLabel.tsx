'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface DnaFieldLabelProps {
  htmlFor?: string;
  children: React.ReactNode;
  /** Show a single typographic required marker (no loud pills). */
  required?: boolean;
  /** Append muted “(optional)” — use instead of repeating “optional” in the label text. */
  optional?: boolean;
  className?: string;
}

export function DnaFieldLabel({
  htmlFor,
  children,
  required,
  optional,
  className,
}: DnaFieldLabelProps) {
  return (
    <Label
      htmlFor={htmlFor}
      className={cn(
        'flex flex-wrap items-baseline gap-x-1.5 gap-y-0 text-[13.5px] font-semibold leading-snug tracking-tight text-foreground',
        className,
      )}
    >
      <span>{children}</span>
      {required ? (
        <span className="text-destructive" aria-hidden>
          *
        </span>
      ) : null}
      {optional ? (
        <span className="text-[13px] font-normal text-muted-foreground">(optional)</span>
      ) : null}
      {required ? <span className="sr-only">(required)</span> : null}
    </Label>
  );
}
