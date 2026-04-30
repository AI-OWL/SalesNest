'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';

const button1Variants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        outline: 'border border-input bg-background text-accent-foreground hover:bg-accent',
      },
      size: {
        sm: 'h-8 rounded-md px-2.5 text-xs [&_svg:not([class*=\'size-\'])]:size-3.5',
        md: 'h-9 rounded-md px-3 text-sm [&_svg:not([class*=\'size-\'])]:size-4',
      },
      mode: {
        default: '',
        icon: 'aspect-square p-0',
        link: 'h-auto rounded-none bg-transparent p-0 shadow-none hover:bg-transparent',
      },
      underlined: {
        none: '',
        dashed:
          'font-medium text-primary underline decoration-dashed decoration-1 underline-offset-4 hover:text-primary/90 [&_svg]:opacity-60',
        solid:
          'font-medium text-primary underline decoration-solid underline-offset-4 hover:text-primary/90 [&_svg]:opacity-60',
      },
    },
    compoundVariants: [
      { variant: 'outline', mode: 'icon', size: 'sm', className: 'size-8' },
      { variant: 'outline', mode: 'icon', size: 'md', className: 'size-9' },
    ],
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      mode: 'default',
      underlined: 'none',
    },
  },
);

export type Button1Props = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button1Variants> & {
    asChild?: boolean;
  };

function Button({
  className,
  variant,
  size,
  mode,
  underlined,
  asChild = false,
  ...props
}: Button1Props) {
  const Comp = asChild ? Slot : 'button';
  const resolvedUnderline = mode === 'link' ? (underlined ?? 'dashed') : 'none';
  return (
    <Comp
      data-slot="button-1"
      className={cn(
        button1Variants({
          variant,
          size,
          mode,
          underlined: resolvedUnderline,
        }),
        className,
      )}
      {...props}
    />
  );
}

function ButtonArrow({
  icon: Icon = ChevronDown,
  className,
  ...props
}: React.SVGProps<SVGSVGElement> & { icon?: LucideIcon }) {
  return <Icon data-slot="button-arrow" className={cn('ms-auto -me-1', className)} {...props} />;
}

export { Button, ButtonArrow, button1Variants };
