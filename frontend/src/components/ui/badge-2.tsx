'use client'

import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badge2Variants = cva(
  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold',
  {
    variants: {
      variant: {
        success: 'bg-[#0f2d21] text-[#24d37b]',
        destructive: 'bg-[#2b1518] text-[#ef4444]',
        primary: 'bg-primary/20 text-primary',
      },
      appearance: {
        default: '',
        light: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      appearance: 'default',
    },
  },
)

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge2Variants>

export function Badge({ className, variant, appearance, ...props }: BadgeProps) {
  return <span className={cn(badge2Variants({ variant, appearance }), className)} {...props} />
}
