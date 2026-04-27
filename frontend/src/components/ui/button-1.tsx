'use client'

import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from '@radix-ui/react-slot'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const button1Variants = cva(
  'inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        dim: 'text-muted-foreground hover:text-foreground hover:bg-accent',
        primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
        outline: 'border border-input bg-background hover:bg-accent',
      },
      size: {
        sm: 'h-7 px-2.5',
        md: 'h-8.5 px-3',
      },
      mode: {
        default: '',
        icon: 'w-8.5 px-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      mode: 'default',
    },
  },
)

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button1Variants> & {
    asChild?: boolean
  }

export function Button({ className, asChild = false, variant, size, mode, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(button1Variants({ variant, size, mode }), className)} {...props} />
}

export function ButtonArrow({
  icon: Icon = ChevronDown,
  className,
  ...props
}: React.SVGProps<SVGSVGElement> & { icon?: LucideIcon }) {
  return <Icon className={cn('ms-auto h-4 w-4', className)} {...props} />
}
