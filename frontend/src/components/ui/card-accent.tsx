'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

type CardAccentContextType = {
  variant: 'default' | 'accent';
};

const CardAccentContext = React.createContext<CardAccentContextType>({
  variant: 'default',
});

function useCardAccentContext() {
  return React.useContext(CardAccentContext);
}

const cardAccentVariants = cva(
  'flex flex-col items-stretch rounded-xl text-card-foreground',
  {
    variants: {
      variant: {
        default: 'border border-border bg-card shadow-sm ring-1 ring-foreground/5',
        accent: 'bg-muted p-1 shadow-sm ring-1 ring-foreground/5',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const cardAccentHeaderVariants = cva('flex min-h-14 flex-wrap items-center justify-between gap-2.5 px-5', {
  variants: {
    variant: {
      default: 'border-b border-border',
      accent: '',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const cardAccentContentVariants = cva('grow p-5', {
  variants: {
    variant: {
      default: '',
      accent: 'rounded-t-xl bg-card [&:last-child]:rounded-b-xl',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const cardAccentTableVariants = cva('grid grow', {
  variants: {
    variant: {
      default: '',
      accent: 'rounded-xl bg-card',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const cardAccentFooterVariants = cva('flex min-h-14 items-center px-5', {
  variants: {
    variant: {
      default: 'border-t border-border',
      accent: 'mt-[2px] rounded-b-xl bg-card',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

function Card({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof cardAccentVariants>) {
  return (
    <CardAccentContext.Provider value={{ variant: variant || 'default' }}>
      <div data-slot="card-accent" className={cn(cardAccentVariants({ variant }), className)} {...props} />
    </CardAccentContext.Provider>
  );
}

function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardAccentContext();
  return <div data-slot="card-accent-header" className={cn(cardAccentHeaderVariants({ variant }), className)} {...props} />;
}

function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardAccentContext();
  return <div data-slot="card-accent-content" className={cn(cardAccentContentVariants({ variant }), className)} {...props} />;
}

function CardTable({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardAccentContext();
  return <div data-slot="card-accent-table" className={cn(cardAccentTableVariants({ variant }), className)} {...props} />;
}

function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardAccentContext();
  return <div data-slot="card-accent-footer" className={cn(cardAccentFooterVariants({ variant }), className)} {...props} />;
}

function CardHeading({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-accent-heading" className={cn('space-y-1', className)} {...props} />;
}

function CardToolbar({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-accent-toolbar" className={cn('flex items-center gap-2.5', className)} {...props} />;
}

function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      data-slot="card-accent-title"
      className={cn('text-base font-semibold leading-none tracking-tight', className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-accent-description" className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTable,
  CardTitle,
  CardToolbar,
};
